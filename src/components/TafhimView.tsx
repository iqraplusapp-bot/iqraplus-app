import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Feather,
  Info,
  Loader2,
  Maximize2,
  Menu,
  Minimize2,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  Search,
  Share2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { fetchMushafPage, fetchSurahAyahs, stripLeadingBismillah, type MushafPageAyah } from '../lib/quranApi';
import type { AyahData } from '../data/quranOffline';
import { formatAyahMarker, highlightTajwidWords, parseAyahWithWaqf, type WaqfInfo } from '../lib/tajwid';
import { WaqfArabicText, WaqfBadges, WaqfLegendStrip } from './WaqfGlyph';
import { clearMediaSession, playArabicWithFallback, updateMediaSession } from '../lib/qariAudio';
import { fetchSurahWbw, playWbwWordAudio, type SurahWbwMap, type WbwWord } from '../lib/quranWbw';
import {
  fetchAyahMorphology,
  formatArabicRootSpaced,
  formatPosLabel,
  type AyahMorphologyBundle,
} from '../lib/quranMorphology';
import {
  defaultTafsirForLanguage,
  defaultTranslationForLanguage,
  fetchAyahTafsirEdition,
  fetchSurahTranslationEdition,
  TAFSIR_EDITIONS,
  TRANSLATION_EDITIONS,
  type TafsirEditionId,
  type TranslationEditionId,
} from '../lib/tafsirApi';
import { QARI_OPTIONS, useReaderPrefs, type QariId } from '../lib/readerPrefs';
import { AyahCardModal, type AyahCardPayload } from './AyahCardModal';
import { TajwidGuideModal } from './TajwidGuideModal';
import { TafsirWordModal } from './TafsirWordModal';

const JUZ_START_PAGES = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
  201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

type PaperTheme = 'auto' | 'clean' | 'sepia';
type TransSize = 'sm' | 'md' | 'lg';
type ColumnWidth = 'narrow' | 'wide';

interface InlineTafsirCacheEntry {
  loading: boolean;
  paragraphs: string[];
  author: string;
  rtl: boolean;
  source: 'cache' | 'online' | 'unavailable';
  editionId: TafsirEditionId;
}

const TAJWID_RULE_LABELS: Record<string, { id: string; en: string; ar: string }> = {
  ghunnah: { id: 'Ghunnah (dengung)', en: 'Ghunnah (nasal)', ar: 'غنة' },
  idgham: { id: 'Idgham (melebur)', en: 'Idgham (merge)', ar: 'إدغام' },
  qalqalah: { id: 'Qalqalah (memantul)', en: 'Qalqalah (echo)', ar: 'قلقلة' },
  mad: { id: 'Mad (panjang)', en: 'Mad (elongation)', ar: 'مد' },
  ikhfa: { id: 'Ikhfa (samar)', en: 'Ikhfa (conceal)', ar: 'إخفاء' },
};

const COPY = {
  id: {
    surahs: 'Surah',
    juz: 'Juz',
    page: 'Halaman',
    perAyah: 'Per Ayat',
    mushaf: 'Mushaf',
    settings: 'Pengaturan',
    navigator: 'Navigasi Al-Qur’an',
    fullscreen: 'Layar Penuh',
    exitFullscreen: 'Keluar Layar Penuh',
    pinPanel: 'Sematkan panel',
    unpinPanel: 'Auto-sembunyi',
    searchSurah: 'Cari nama, nomor, atau arti surah...',
    displaySection: 'Tampilan Bacaan',
    wbw: 'Terjemahan Per Kata',
    latin: 'Transliterasi Latin',
    trans: 'Terjemahan Ayat',
    tajwid: 'Warna Tajwid',
    inlineTafsirDefault: 'Tafsir Ringkas Terbuka',
    editionsSection: 'Terjemahan & Tafsir',
    transEdition: 'Edisi Terjemahan',
    tafsirEdition: 'Edisi Tafsir Utama',
    typographySection: 'Tipografi & Kenyamanan',
    arabicSize: 'Ukuran Arab',
    transSize: 'Ukuran Terjemahan',
    columnWidth: 'Lebar Bacaan',
    narrow: 'Nyaman',
    wide: 'Lebar',
    paperTheme: 'Tema Kertas',
    themeAuto: 'Otomatis',
    themeClean: 'Bersih',
    themeSepia: 'Hangat',
    audioSection: 'Audio & Qari',
    qari: 'Qari',
    repeat: 'Ulangi Ayat',
    autoNext: 'Lanjut Ayat Otomatis',
    quickLinks: 'Referensi Cepat',
    tajwidGuide: 'Panduan Tajwid',
    resumeRead: 'Lanjut Baca',
    ayah: 'Ayat',
    loadingSurah: 'Memuat ayat…',
    loadingWbw: 'Memuat makna per kata…',
    loadingTafsir: 'Memuat tafsir…',
    noTafsir: 'Edisi tafsir ini belum tersedia offline.',
    readTafsir: 'Tafsir',
    hideTafsir: 'Tutup Tafsir',
    fullDetail: 'Deskripsi Lengkap, Kata & Catatan',
    playWord: 'Putar Kata',
    inspectRootAi: 'Bedah Akar & Morfologi',
    openWordDrawer: 'Detail Kata',
    surahInfo: 'Info Surah',
    revelation: 'Turun di',
    ayahCount: 'Jumlah Ayat',
    startJuz: 'Mulai Juz',
    startPage: 'Mulai Halaman',
    openInMushaf: 'Buka di Mushaf',
    readOpeningTafsir: 'Tafsir Ayat Pertama',
    playAudioAria: 'Putar audio ayat',
    stopAudioAria: 'Hentikan audio',
    copyAria: 'Salin ayat',
    copied: 'Teks disalin ke clipboard.',
    bookmarkAria: 'Simpan penanda',
    noteAria: 'Catatan Tadabbur',
    shareAria: 'Bagikan kartu ayat',
    tahfidzAria: 'Tambah ke Tahfidz',
    sourceOnline: 'Tersinkron',
    sourceCache: 'Offline Cache',
    sourceOffline: 'Paket Offline',
    audioUnavailable: 'Audio belum tersedia offline.',
    goToPage: 'Lompat',
    close: 'Tutup',
    tapWordTip: 'Ketuk kata untuk audio & detail makna',
    prevSurah: 'Surah Sebelumnya',
    nextSurah: 'Surah Berikutnya',
    wordIndex: (p: number) => `Kata ke-${p}`,
    revelationPlace: (r: string) => (r === 'Makkiyah' ? 'Makkiyah' : 'Madaniyah'),
  },
  en: {
    surahs: 'Surahs',
    juz: 'Juz',
    page: 'Page',
    perAyah: 'By Ayah',
    mushaf: 'Mushaf',
    settings: 'Settings',
    navigator: 'Quran Navigation',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit Fullscreen',
    pinPanel: 'Pin panel',
    unpinPanel: 'Auto-hide',
    searchSurah: 'Search surah name, number, or meaning...',
    displaySection: 'Reading Display',
    wbw: 'Word-by-Word Meaning',
    latin: 'Transliteration',
    trans: 'Ayah Translation',
    tajwid: 'Tajwid Coloring',
    inlineTafsirDefault: 'Expand Tafsir Inline',
    editionsSection: 'Translation & Tafsir',
    transEdition: 'Translation Edition',
    tafsirEdition: 'Primary Tafsir Edition',
    typographySection: 'Typography & Comfort',
    arabicSize: 'Arabic Size',
    transSize: 'Translation Size',
    columnWidth: 'Reading Width',
    narrow: 'Comfort',
    wide: 'Wide',
    paperTheme: 'Paper Tone',
    themeAuto: 'Auto',
    themeClean: 'Clean',
    themeSepia: 'Warm',
    audioSection: 'Audio & Reciter',
    qari: 'Reciter',
    repeat: 'Repeat Ayah',
    autoNext: 'Auto-play Next Ayah',
    quickLinks: 'Quick References',
    tajwidGuide: 'Tajwid Guide',
    resumeRead: 'Resume Reading',
    ayah: 'Ayah',
    loadingSurah: 'Loading ayahs…',
    loadingWbw: 'Loading word-by-word meanings…',
    loadingTafsir: 'Loading tafsir…',
    noTafsir: 'This tafsir edition is unavailable offline right now.',
    readTafsir: 'Tafsir',
    hideTafsir: 'Hide Tafsir',
    fullDetail: 'Full Tafsir, Words & Notes',
    playWord: 'Play Word',
    inspectRootAi: 'Root & Morphology',
    openWordDrawer: 'Word Detail',
    surahInfo: 'Surah Info',
    revelation: 'Revelation',
    ayahCount: 'Ayahs',
    startJuz: 'Starts Juz',
    startPage: 'Starts Page',
    openInMushaf: 'Open in Mushaf',
    readOpeningTafsir: 'First Ayah Tafsir',
    playAudioAria: 'Play ayah audio',
    stopAudioAria: 'Stop audio',
    copyAria: 'Copy ayah',
    copied: 'Copied to clipboard.',
    bookmarkAria: 'Bookmark ayah',
    noteAria: 'Tadabbur Note',
    shareAria: 'Share ayah card',
    tahfidzAria: 'Add to Tahfidz',
    sourceOnline: 'Synced',
    sourceCache: 'Offline Cache',
    sourceOffline: 'Offline Pack',
    audioUnavailable: 'Audio is not available offline yet.',
    goToPage: 'Go',
    close: 'Close',
    tapWordTip: 'Tap any word for audio & meaning',
    prevSurah: 'Previous Surah',
    nextSurah: 'Next Surah',
    wordIndex: (p: number) => `Word #${p}`,
    revelationPlace: (r: string) => (r === 'Makkiyah' ? 'Makkan' : 'Madinan'),
  },
  ar: {
    surahs: 'السور',
    juz: 'الجزء',
    page: 'صفحة',
    perAyah: 'بالآيات',
    mushaf: 'المصحف',
    settings: 'الإعدادات',
    navigator: 'فهرس القرآن',
    fullscreen: 'ملء الشاشة',
    exitFullscreen: 'إنهاء ملء الشاشة',
    pinPanel: 'تثبيت اللوحة',
    unpinPanel: 'إخفاء تلقائي',
    searchSurah: 'ابحث باسم السورة أو رقمها...',
    displaySection: 'عرض القراءة',
    wbw: 'معاني الكلمات',
    latin: 'النطق اللاتيني',
    trans: 'ترجمة الآية',
    tajwid: 'ألوان التجويد',
    inlineTafsirDefault: 'إظهار التفسير أسفل الآية',
    editionsSection: 'الترجمة والتفسير',
    transEdition: 'إصدار الترجمة',
    tafsirEdition: 'التفسير الأساسي',
    typographySection: 'الخط والراحة',
    arabicSize: 'حجم الخط العربي',
    transSize: 'حجم الترجمة',
    columnWidth: 'عرض العمود',
    narrow: 'مريح',
    wide: 'واسع',
    paperTheme: 'لون الصفحة',
    themeAuto: 'تلقائي',
    themeClean: 'نقي',
    themeSepia: 'دافئ',
    audioSection: 'التلاوة والقارئ',
    qari: 'القارئ',
    repeat: 'تكرار الآية',
    autoNext: 'تشغيل الآية التالية تلقائياً',
    quickLinks: 'مراجع سريعة',
    tajwidGuide: 'دليل التجويد',
    resumeRead: 'متابعة القراءة',
    ayah: 'آية',
    loadingSurah: 'جارٍ تحميل الآيات…',
    loadingWbw: 'جارٍ تحميل معاني الكلمات…',
    loadingTafsir: 'جارٍ تحميل التفسير…',
    noTafsir: 'هذا التفسير غير متاح دون اتصال حالياً.',
    readTafsir: 'التفسير',
    hideTafsir: 'إخفاء التفسير',
    fullDetail: 'التفسير الكامل والكلمات والملاحظات',
    playWord: 'نطق الكلمة',
    inspectRootAi: 'الجذر والصرف',
    openWordDrawer: 'تفاصيل الكلمة',
    surahInfo: 'معلومات السورة',
    revelation: 'مكان النزول',
    ayahCount: 'عدد الآيات',
    startJuz: 'تبدأ بالجزء',
    startPage: 'تبدأ بصفحة',
    openInMushaf: 'فتح في المصحف',
    readOpeningTafsir: 'تفسير الآية الأولى',
    playAudioAria: 'تشغيل التلاوة',
    stopAudioAria: 'إيقاف التلاوة',
    copyAria: 'نسخ الآية',
    copied: 'تم النسخ.',
    bookmarkAria: 'حفظ علامة',
    noteAria: 'ملاحظة تدبر',
    shareAria: 'مشاركة البطاقة',
    tahfidzAria: 'إضافة للتحفيظ',
    sourceOnline: 'متزامن',
    sourceCache: 'محفوظ محلياً',
    sourceOffline: 'حزمة دون اتصال',
    audioUnavailable: 'الصوت غير متاح دون اتصال حالياً.',
    goToPage: 'انتقال',
    close: 'إغلاق',
    tapWordTip: 'اضغط على أي كلمة لسماع نطقها وتفاصيلها',
    prevSurah: 'السورة السابقة',
    nextSurah: 'السورة التالية',
    wordIndex: (p: number) => `كلمة #${p}`,
    revelationPlace: (r: string) => (r === 'Makkiyah' ? 'مكية' : 'مدنية'),
  },
} as const;

export const TafhimView: React.FC = () => {
  const {
    activeSurah,
    setActiveSurah,
    lastReadSurah,
    lastReadAyah,
    language,
    bookmarks,
    toggleBookmark,
    saveLastRead,
    addTahfidzItem,
    showToast,
  } = useApp();

  const c = COPY[language];
  const { prefs, updatePref } = useReaderPrefs();

  // Reader mode & fullscreen
  const [mode, setMode] = useState<'list' | 'mushaf'>('list');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Auto-hiding slide-over panels
  const [navOpen, setNavOpen] = useState(false);
  const [navTab, setNavTab] = useState<'surah' | 'juz' | 'page'>('surah');
  const [searchQuery, setSearchQuery] = useState('');
  const [configOpen, setConfigOpen] = useState(false);
  const [configPinned, setConfigPinned] = useState(false);
  const [surahInfoOpen, setSurahInfoOpen] = useState(false);
  const configHideTimerRef = useRef<number | null>(null);

  // Content state
  const [ayahs, setAyahs] = useState<AyahData[]>([]);
  const [loading, setLoading] = useState(false);
  const [dataSource, setDataSource] = useState<'offline' | 'cache' | 'online'>('offline');
  const [wbwMap, setWbwMap] = useState<SurahWbwMap>({});
  const [wbwLoading, setWbwLoading] = useState(false);

  // Display preferences
  const [showWbw, setShowWbw] = useState(true);
  const [showLatin, setShowLatin] = useState(prefs.showLatin);
  const [showTranslation, setShowTranslation] = useState(prefs.showTranslation);
  const [showTajwid, setShowTajwid] = useState(true);
  const [inlineTafsirDefault, setInlineTafsirDefault] = useState(false);
  const [arabicScale, setArabicScale] = useState(2); // 1..4
  const [transSize, setTransSize] = useState<TransSize>('md');
  const [columnWidth, setColumnWidth] = useState<ColumnWidth>('narrow');
  const [paperTheme, setPaperTheme] = useState<PaperTheme>('auto');
  const [translationEdition, setTranslationEdition] = useState<TranslationEditionId>(() =>
    defaultTranslationForLanguage(language)
  );
  const [tafsirEdition, setTafsirEdition] = useState<TafsirEditionId>(() =>
    defaultTafsirForLanguage(language)
  );
  const [translationMap, setTranslationMap] = useState<Record<number, string>>({});

  // Clickable inline expansions (word detail + inline tafsir per ayah)
  const [selectedWord, setSelectedWord] = useState<{ ayahNumber: number; word: WbwWord } | null>(null);
  const [selectedWordMorph, setSelectedWordMorph] = useState<Record<number, AyahMorphologyBundle>>({});
  const [expandedTafsirAyahs, setExpandedTafsirAyahs] = useState<Record<number, InlineTafsirCacheEntry>>({});

  // Audio playback
  const [playingAyahNum, setPlayingAyahNum] = useState<number | null>(null);
  const [activeAyahNum, setActiveAyahNum] = useState(1);
  const [repeatCount, setRepeatCount] = useState<1 | 3 | 5 | 'inf'>(1);
  const [loopIter, setLoopIter] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);
  const playActiveRef = useRef(false);
  const loopIterRef = useRef(0);
  const repeatRef = useRef<1 | 3 | 5 | 'inf'>(1);
  const autoNextRef = useRef(prefs.autoPlayNext);
  const qariRef = useRef<QariId>(prefs.qari);
  const ayahsRef = useRef<AyahData[]>([]);
  const surahRef = useRef(activeSurah);

  // 604-page Madani Mushaf state
  const [mushafPage, setMushafPage] = useState(1);
  const [mushafPageInput, setMushafPageInput] = useState('1');
  const [mushafAyahs, setMushafAyahs] = useState<MushafPageAyah[]>([]);
  const [mushafLoading, setMushafLoading] = useState(false);
  const [mushafSource, setMushafSource] = useState<'offline' | 'cache' | 'online'>('offline');
  const swipeStartXRef = useRef<number | null>(null);

  // Drawers / Modals
  const [tajwidGuideOpen, setTajwidGuideOpen] = useState(false);
  const [shareCardAyah, setShareCardAyah] = useState<AyahCardPayload | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'tafsir' | 'words' | 'note'>('tafsir');
  const [drawerSurah, setDrawerSurah] = useState<{ number: number; name: string } | null>(null);
  const [drawerAyah, setDrawerAyah] = useState<AyahData | null>(null);
  const [drawerWordPos, setDrawerWordPos] = useState<number | null>(null);

  const surahMeta = SURAHS.find((s) => s.number === activeSurah) ?? SURAHS[0];
  const activeTransMeta = TRANSLATION_EDITIONS.find((t) => t.id === translationEdition);
  const activeTafsirMeta = TAFSIR_EDITIONS.find((t) => t.id === tafsirEdition);

  useEffect(() => {
    repeatRef.current = repeatCount;
  }, [repeatCount]);
  useEffect(() => {
    autoNextRef.current = prefs.autoPlayNext;
  }, [prefs.autoPlayNext]);
  useEffect(() => {
    qariRef.current = prefs.qari;
  }, [prefs.qari]);
  useEffect(() => {
    ayahsRef.current = ayahs;
  }, [ayahs]);
  useEffect(() => {
    surahRef.current = activeSurah;
  }, [activeSurah]);

  const stopAudio = useCallback(() => {
    playActiveRef.current = false;
    loopIterRef.current = 0;
    setLoopIter(0);
    if (audioRef.current) {
      try {
        audioRef.current.pause();
      } catch {
        // ignore
      }
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setPlayingAyahNum(null);
    clearMediaSession();
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
      if (configHideTimerRef.current) window.clearTimeout(configHideTimerRef.current);
    };
  }, [stopAudio]);

  // Sync native fullscreen exits cleanly
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        // User pressed Escape in native browser fullscreen — keep in sync cleanly
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [isFullscreen]);

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      if (next) {
        setNavOpen(false);
        if (!configPinned) setConfigOpen(false);
        document.documentElement.requestFullscreen?.().catch(() => {
          // Sandboxed iframe may block native fullscreen; CSS full-viewport mode remains active.
        });
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {
          // ignore
        });
      }
      return next;
    });
  }, [configPinned]);

  // Keyboard shortcuts: Esc closes overlays/exits fullscreen; F toggles fullscreen; arrows in mushaf
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if (e.key === 'Escape') {
        if (configOpen) {
          setConfigOpen(false);
        } else if (navOpen) {
          setNavOpen(false);
        } else if (surahInfoOpen) {
          setSurahInfoOpen(false);
        } else if (selectedWord) {
          setSelectedWord(null);
        } else if (isFullscreen && !drawerOpen && !shareCardAyah && !tajwidGuideOpen) {
          setIsFullscreen(false);
          if (document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
          }
        }
        return;
      }
      if (inInput) return;
      if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        toggleFullscreen();
      }
      if (mode === 'mushaf') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setMushafPage((p) => Math.min(604, p + 1));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setMushafPage((p) => Math.max(1, p - 1));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [configOpen, navOpen, surahInfoOpen, selectedWord, isFullscreen, drawerOpen, shareCardAyah, tajwidGuideOpen, mode, toggleFullscreen]);

  // Load surah ayahs
  useEffect(() => {
    let active = true;
    stopAudio();
    setLoading(true);
    setActiveAyahNum(1);
    setSelectedWord(null);
    setSelectedWordMorph({});
    setExpandedTafsirAyahs({});
    setSurahInfoOpen(false);
    fetchSurahAyahs(activeSurah)
      .then((aRes) => {
        if (!active) return;
        setAyahs(aRes.ayahs);
        setDataSource(aRes.source);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSurah, stopAudio]);

  // Load Word-by-Word meanings lazily
  useEffect(() => {
    if (!showWbw && !drawerOpen && !selectedWord) return;
    let active = true;
    setWbwLoading(true);
    fetchSurahWbw(activeSurah, language)
      .then((map) => {
        if (active) setWbwMap(map);
      })
      .finally(() => {
        if (active) setWbwLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSurah, language, showWbw, drawerOpen, selectedWord]);

  // Load instant Quranpedia morphology when a word is tapped inline
  useEffect(() => {
    if (!selectedWord) return;
    const ayahNum = selectedWord.ayahNumber;
    if (selectedWordMorph[ayahNum]) return;
    let active = true;
    fetchAyahMorphology(activeSurah, ayahNum).then((bundle) => {
      if (!active) return;
      setSelectedWordMorph((prev) => ({ ...prev, [ayahNum]: bundle }));
    });
    return () => {
      active = false;
    };
  }, [activeSurah, selectedWord, selectedWordMorph]);

  // Load selected translation edition
  useEffect(() => {
    let active = true;
    fetchSurahTranslationEdition(translationEdition, activeSurah).then((map) => {
      if (active) setTranslationMap(map);
    });
    return () => {
      active = false;
    };
  }, [translationEdition, activeSurah]);

  // Clear inline tafsir cache if user switches global tafsir edition in side config
  const loadInlineTafsir = useCallback(
    async (ayahNum: number, edId: TafsirEditionId) => {
      setExpandedTafsirAyahs((prev) => ({
        ...prev,
        [ayahNum]: {
          loading: true,
          paragraphs: [],
          author: '',
          rtl: false,
          source: 'cache',
          editionId: edId,
        },
      }));
      const res = await fetchAyahTafsirEdition(edId, surahRef.current, ayahNum);
      setExpandedTafsirAyahs((prev) => {
        if (!prev[ayahNum]) return prev;
        return {
          ...prev,
          [ayahNum]: {
            loading: false,
            paragraphs: res.paragraphs,
            author: res.author,
            rtl: res.rtl,
            source: res.source,
            editionId: edId,
          },
        };
      });
    },
    []
  );

  const toggleInlineTafsir = useCallback(
    (ayahNum: number) => {
      setExpandedTafsirAyahs((prev) => {
        if (prev[ayahNum]) {
          const next = { ...prev };
          delete next[ayahNum];
          return next;
        }
        return prev;
      });
      if (!expandedTafsirAyahs[ayahNum]) {
        saveLastRead(activeSurah, ayahNum);
        void loadInlineTafsir(ayahNum, tafsirEdition);
      }
    },
    [expandedTafsirAyahs, loadInlineTafsir, tafsirEdition, saveLastRead, activeSurah]
  );

  // Refresh open inline tafsirs when tafsirEdition changes
  useEffect(() => {
    const openKeys = Object.keys(expandedTafsirAyahs).map(Number);
    for (const num of openKeys) {
      if (expandedTafsirAyahs[num]?.editionId !== tafsirEdition) {
        void loadInlineTafsir(num, tafsirEdition);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tafsirEdition]);

  // If user turns on "Tafsir Ringkas Terbuka", auto-expand first 5 ayahs smoothly
  useEffect(() => {
    if (!inlineTafsirDefault || mode !== 'list' || ayahs.length === 0) return;
    ayahs.slice(0, 5).forEach((a) => {
      if (!expandedTafsirAyahs[a.number]) {
        void loadInlineTafsir(a.number, tafsirEdition);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inlineTafsirDefault, activeSurah, ayahs.length, mode]);

  // Load 604-page Madani Mushaf
  useEffect(() => {
    if (mode !== 'mushaf') return;
    let active = true;
    setMushafLoading(true);
    setMushafPageInput(String(mushafPage));
    fetchMushafPage(mushafPage)
      .then((res) => {
        if (!active) return;
        setMushafAyahs(res.ayahs);
        setMushafSource(res.source);
      })
      .finally(() => {
        if (active) setMushafLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, mushafPage]);

  const scrollToAyah = useCallback((ayahNum: number) => {
    setActiveAyahNum(ayahNum);
    const el = document.getElementById(`tafhim-ayah-${ayahNum}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  const playAyahSequence = useCallback(
    (ayahNum: number) => {
      const target = ayahsRef.current.find((a) => a.number === ayahNum);
      if (!target) {
        stopAudio();
        return;
      }
      playActiveRef.current = true;
      setActiveAyahNum(ayahNum);
      scrollToAyah(ayahNum);
      const sMeta = SURAHS.find((s) => s.number === surahRef.current);
      const qObj = QARI_OPTIONS.find((q) => q.id === qariRef.current);

      playArabicWithFallback({
        text: target.arabic,
        preferredUrl: target.audioUrl,
        surahNumber: surahRef.current,
        ayahNumber: target.number,
        qariId: qariRef.current,
        audioRef,
        onStart: () => {
          setPlayingAyahNum(ayahNum);
          updateMediaSession({
            title: `QS. ${sMeta?.name ?? `Surah ${surahRef.current}`} : ${target.number}`,
            artist: qObj?.name ?? 'Alafasy',
            onPlay: () => playAyahSequence(ayahNum),
            onPause: () => stopAudio(),
            onStop: () => stopAudio(),
            onPrev: ayahNum > 1 ? () => playAyahSequence(ayahNum - 1) : undefined,
            onNext:
              ayahNum < ayahsRef.current.length ? () => playAyahSequence(ayahNum + 1) : undefined,
          });
        },
        onEnd: () => {
          if (!playActiveRef.current) {
            setPlayingAyahNum(null);
            return;
          }
          const limit = repeatRef.current;
          if (limit !== 1) {
            const nextIter = loopIterRef.current + 1;
            if (limit === 'inf' || nextIter < limit) {
              loopIterRef.current = nextIter;
              setLoopIter(nextIter);
              playAyahSequence(ayahNum);
              return;
            }
            loopIterRef.current = 0;
            setLoopIter(0);
          }
          if (autoNextRef.current) {
            const idx = ayahsRef.current.findIndex((a) => a.number === ayahNum);
            const nextAyah = idx >= 0 ? ayahsRef.current[idx + 1] : undefined;
            if (nextAyah) {
              playAyahSequence(nextAyah.number);
              return;
            }
          }
          playActiveRef.current = false;
          setPlayingAyahNum(null);
          clearMediaSession();
        },
        onError: () => {
          stopAudio();
          showToast(c.audioUnavailable);
        },
      });
    },
    [c.audioUnavailable, scrollToAyah, showToast, stopAudio]
  );

  const toggleAyahAudio = (a: AyahData) => {
    if (playingAyahNum === a.number) {
      stopAudio();
      return;
    }
    loopIterRef.current = 0;
    setLoopIter(0);
    playAyahSequence(a.number);
  };

  const openDrawer = (
    ayah: AyahData,
    tab: 'tafsir' | 'words' | 'note' = 'tafsir',
    surahOverride?: { number: number; name: string },
    wordPos: number | null = null
  ) => {
    const s = surahOverride ?? { number: surahMeta.number, name: surahMeta.name };
    saveLastRead(s.number, ayah.number);
    setActiveAyahNum(ayah.number);
    setDrawerSurah(s);
    setDrawerAyah(ayah);
    setDrawerTab(tab);
    setDrawerWordPos(wordPos);
    setDrawerOpen(true);
  };

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SURAHS;
    return SURAHS.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.meaningId.toLowerCase().includes(q) ||
        s.arabicName.includes(searchQuery.trim()) ||
        String(s.number) === q
    );
  }, [searchQuery]);

  // Auto-hide hover handlers for Configuration side panel
  const cancelConfigHide = () => {
    if (configHideTimerRef.current) {
      window.clearTimeout(configHideTimerRef.current);
      configHideTimerRef.current = null;
    }
  };

  const scheduleConfigHide = () => {
    if (configPinned) return;
    cancelConfigHide();
    configHideTimerRef.current = window.setTimeout(() => {
      setConfigOpen(false);
    }, 450);
  };

  // Visual theme tokens for calm reading canvas
  const isSepia = paperTheme === 'sepia';
  const isClean = paperTheme === 'clean';
  const canvasBgClass = isSepia
    ? 'bg-[#F8F3E8] text-[#2B241A]'
    : isClean
      ? 'bg-white text-[#17211C]'
      : 'bg-[#FAFBF9] dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE]';
  const headerBgClass = isSepia
    ? 'bg-[#F8F3E8]/92 border-[#E4DAC5] text-[#2B241A]'
    : isClean
      ? 'bg-white/92 border-[#E8EDE9] text-[#17211C]'
      : 'bg-[#FAFBF9]/92 dark:bg-[#0D1210]/92 border-[#E3E9E4] dark:border-[#1E2823] text-[#17211C] dark:text-[#EEF2EE]';
  const dividerClass = isSepia
    ? 'border-[#E6DCC8]'
    : isClean
      ? 'border-[#ECEFEC]'
      : 'border-[#E6ECE7] dark:border-[#1E2823]';
  const mutedTextClass = isSepia
    ? 'text-[#6D604E]'
    : isClean
      ? 'text-[#5E6E66]'
      : 'text-[#5E6E66] dark:text-[#8FA097]';
  const subSurfaceClass = isSepia
    ? 'bg-[#EFE7D6] text-[#2B241A]'
    : isClean
      ? 'bg-[#F4F7F4] text-[#17211C]'
      : 'bg-[#F2F6F3] dark:bg-[#141D18] text-[#17211C] dark:text-[#E6EEE9]';

  const arabicSizeClass =
    arabicScale === 1
      ? 'text-2xl sm:text-[28px]'
      : arabicScale === 3
        ? 'text-4xl sm:text-[42px]'
        : arabicScale === 4
          ? 'text-[42px] sm:text-5xl'
          : 'text-3xl sm:text-[34px]';
  const wbwArabicClass =
    arabicScale === 1
      ? 'text-xl sm:text-2xl'
      : arabicScale === 3
        ? 'text-3xl sm:text-4xl'
        : arabicScale === 4
          ? 'text-4xl sm:text-[42px]'
          : 'text-2xl sm:text-[28px]';
  const transTextClass =
    transSize === 'sm'
      ? 'text-xs sm:text-sm'
      : transSize === 'lg'
        ? 'text-base sm:text-lg'
        : 'text-sm sm:text-[15.5px]';
  const readerMeasureClass = columnWidth === 'wide' ? 'max-w-5xl' : 'max-w-3xl';

  const progressPct = ayahs.length > 0 ? Math.min(100, Math.round((activeAyahNum / ayahs.length) * 100)) : 0;
  const showBasmalah = surahMeta.number !== 1 && surahMeta.number !== 9;
  const sourceLabel =
    dataSource === 'online' ? c.sourceOnline : dataSource === 'cache' ? c.sourceCache : c.sourceOffline;
  const activeQari = QARI_OPTIONS.find((q) => q.id === prefs.qari);

  return (
    <div
      className={
        isFullscreen
          ? `fixed inset-0 z-40 overflow-y-auto ${canvasBgClass}`
          : `min-h-[calc(100vh-5rem)] rounded-2xl border ${dividerClass} ${canvasBgClass} relative overflow-x-clip transition-colors`
      }
    >
      {/* Minimal Single-Row Reader Header (GTAF Style) */}
      <header
        className={`sticky top-0 z-20 border-b backdrop-blur-md transition-colors ${headerBgClass}`}
      >
        <div className="h-14 px-3 sm:px-5 flex items-center justify-between gap-2">
          {/* Start Zone: Navigator trigger + clickable Surah name + Ayah jump */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                setNavOpen((v) => !v);
                if (!configPinned) setConfigOpen(false);
              }}
              aria-label={c.navigator}
              title={c.navigator}
              className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors shrink-0"
            >
              <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setNavTab('surah');
                setNavOpen(true);
              }}
              className="inline-flex items-center gap-1.5 min-w-0 px-1.5 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <span className="font-mono text-xs tabular-nums text-[#0F5132] dark:text-[#7BC49A] shrink-0">
                {surahMeta.number}.
              </span>
              <span className="text-sm sm:text-[15px] font-semibold truncate">{surahMeta.name}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>

            {mode === 'list' && ayahs.length > 0 && (
              <select
                aria-label={c.ayah}
                value={activeAyahNum}
                onChange={(e) => scrollToAyah(Number(e.target.value))}
                className={`hidden sm:inline-block rounded-lg border ${dividerClass} bg-transparent px-2 py-1 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-[#0F5132]/40`}
              >
                {ayahs.map((a) => (
                  <option key={a.number} value={a.number} className="text-[#17211C] bg-white">
                    {c.ayah} {a.number}/{ayahs.length}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Center Zone: Clean Mode Switch */}
          <div className={`inline-flex items-center p-0.5 rounded-lg ${subSurfaceClass} shrink-0`}>
            {(['list', 'mushaf'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-2.5 sm:px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-all ${
                  mode === m
                    ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                    : `${mutedTextClass} hover:opacity-100`
                }`}
              >
                {m === 'list' ? c.perAyah : c.mushaf}
              </button>
            ))}
          </div>

          {/* End Zone: Fullscreen + Auto-hide Configuration Panel Toggle */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? c.exitFullscreen : c.fullscreen}
              title={`${isFullscreen ? c.exitFullscreen : c.fullscreen} (F)`}
              className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                cancelConfigHide();
                setConfigOpen((v) => !v);
                setNavOpen(false);
              }}
              aria-label={c.settings}
              title={c.settings}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                configOpen
                  ? 'bg-[#0F5132] text-white'
                  : 'hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden md:inline whitespace-nowrap">{c.settings}</span>
            </button>
          </div>
        </div>

        {/* Hairline Reading Progress Bar */}
        {mode === 'list' && (
          <div className="h-[2px] w-full bg-black/[0.05] dark:bg-white/[0.05]">
            <div
              className="h-full bg-[#0F5132] dark:bg-[#7BC49A] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </header>

      {/* Subtle Desktop Auto-Reveal Edge Handle for Side Configuration Panel */}
      {!configOpen && (
        <button
          type="button"
          onMouseEnter={() => {
            cancelConfigHide();
            setConfigOpen(true);
          }}
          onClick={() => {
            cancelConfigHide();
            setConfigOpen(true);
          }}
          aria-label={c.settings}
          title={c.settings}
          className="hidden lg:flex fixed end-0 top-1/2 -translate-y-1/2 z-30 items-center justify-center w-6 h-16 rounded-s-xl border border-e-0 border-[#DCE3DD] dark:border-[#24302A] bg-white/85 dark:bg-[#131A17]/85 text-[#5E6E66] dark:text-[#8FA097] hover:text-[#0F5132] dark:hover:text-[#7BC49A] hover:w-8 transition-all shadow-sm backdrop-blur-sm"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Main Serene Reading Stage */}
      <div className={`mx-auto px-4 sm:px-8 pt-8 sm:pt-12 pb-28 ${readerMeasureClass}`}>
        {mode === 'list' ? (
          <>
            {/* Centered Archival Surah Opening */}
            <div className="text-center pb-8 sm:pb-10 space-y-3">
              <div className={`flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs ${mutedTextClass}`}>
                <span>{c.revelationPlace(surahMeta.revelationType)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{surahMeta.ayahCount} {c.ayah}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{c.juz} {surahMeta.startJuz}</span>
                <span aria-hidden="true">·</span>
                <span>{sourceLabel}</span>
              </div>

              <button
                type="button"
                onClick={() => setSurahInfoOpen((v) => !v)}
                className="group inline-flex flex-col items-center gap-1.5 rounded-xl px-4 py-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors"
              >
                <span className="font-arabic text-4xl sm:text-5xl text-[#0F5132] dark:text-[#7BC49A] leading-tight">
                  {surahMeta.arabicName}
                </span>
                <span className="inline-flex items-center gap-1.5 text-lg sm:text-xl font-semibold tracking-tight">
                  <span>{surahMeta.name}</span>
                  <span className={`font-normal ${mutedTextClass}`}>— {surahMeta.meaningId}</span>
                  <Info className={`w-3.5 h-3.5 ${mutedTextClass} opacity-60 group-hover:opacity-100`} />
                </span>
              </button>

              {/* Clickable Extended Surah Description Panel */}
              {surahInfoOpen && (
                <div className={`mx-auto max-w-lg mt-3 rounded-2xl border ${dividerClass} p-4 sm:p-5 text-start space-y-4 ${subSurfaceClass}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{c.surahInfo} — {surahMeta.name}</h3>
                    <button
                      type="button"
                      onClick={() => setSurahInfoOpen(false)}
                      aria-label={c.close}
                      className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <dl className={`grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs border-t pt-3 ${dividerClass}`}>
                    <div>
                      <dt className={mutedTextClass}>{c.revelation}</dt>
                      <dd className="font-medium mt-0.5">{c.revelationPlace(surahMeta.revelationType)}</dd>
                    </div>
                    <div>
                      <dt className={mutedTextClass}>{c.ayahCount}</dt>
                      <dd className="font-medium tabular-nums mt-0.5">{surahMeta.ayahCount}</dd>
                    </div>
                    <div>
                      <dt className={mutedTextClass}>{c.startJuz}</dt>
                      <dd className="font-medium tabular-nums mt-0.5">{c.juz} {surahMeta.startJuz}</dd>
                    </div>
                    <div>
                      <dt className={mutedTextClass}>{c.startPage}</dt>
                      <dd className="font-medium tabular-nums mt-0.5">{c.page} {surahMeta.startPage}</dd>
                    </div>
                  </dl>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMushafPage(surahMeta.startPage);
                        setMode('mushaf');
                        setSurahInfoOpen(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D1210] border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-medium hover:border-[#0F5132]/50 transition-colors"
                    >
                      {c.openInMushaf}
                    </button>
                    {ayahs[0] && (
                      <button
                        type="button"
                        onClick={() => {
                          setSurahInfoOpen(false);
                          openDrawer(ayahs[0], 'tafsir');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-medium hover:bg-[#0B3E26] transition-colors"
                      >
                        {c.readOpeningTafsir}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {showBasmalah && (
                <p
                  dir="rtl"
                  className="pt-4 font-arabic text-2xl sm:text-3xl text-[#17211C]/90 dark:text-[#EEF2EE]/90"
                  style={isSepia ? { color: '#2B241A' } : undefined}
                >
                  بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                </p>
              )}

              {showWbw && (
                <p className={`text-[11px] ${mutedTextClass} pt-1`}>{c.tapWordTip}</p>
              )}
            </div>

            {loading ? (
              <div className={`py-20 flex items-center justify-center gap-2 text-sm ${mutedTextClass}`}>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{c.loadingSurah}</span>
              </div>
            ) : (
              <div>
                {showWbw && wbwLoading && (
                  <p className={`text-center text-[11px] ${mutedTextClass} pb-4`}>{c.loadingWbw}</p>
                )}

                <div className={`divide-y border-t ${dividerClass}`}>
                  {ayahs.map((a) => {
                    const isBookmarked = bookmarks.some(
                      (b) => b.id === `bm_${surahMeta.number}_${a.number}`
                    );
                    const isPlaying = playingAyahNum === a.number;
                    const words = wbwMap[a.number] ?? [];
                    const effectiveTranslation = translationMap[a.number] || a.translation;
                    const inlineTafsir = expandedTafsirAyahs[a.number];
                    const activeWordForAyah =
                      selectedWord?.ayahNumber === a.number ? selectedWord.word : null;

                    return (
                      <article
                        id={`tafhim-ayah-${a.number}`}
                        key={a.number}
                        className={`py-8 sm:py-10 space-y-5 transition-colors rounded-xl ${
                          isPlaying
                            ? 'bg-[#0F5132]/[0.045] dark:bg-[#7BC49A]/[0.06] -mx-3 sm:-mx-5 px-3 sm:px-5'
                            : ''
                        }`}
                      >
                        {/* Minimal Quiet Action Row */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openDrawer(a, 'tafsir')}
                            title={c.fullDetail}
                            className="inline-flex items-center gap-2 font-mono text-xs font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A] hover:underline underline-offset-4"
                          >
                            <span>
                              {surahMeta.number}:{a.number}
                            </span>
                            {isPlaying && repeatCount !== 1 && (
                              <span className={`text-[11px] font-normal ${mutedTextClass}`}>
                                · {repeatCount === 'inf' ? `${loopIter + 1}/∞` : `${loopIter + 1}/${repeatCount}`}
                              </span>
                            )}
                          </button>

                          <div className="flex items-center gap-0.5 sm:gap-1">
                            <button
                              type="button"
                              onClick={() => toggleAyahAudio(a)}
                              aria-label={isPlaying ? c.stopAudioAria : c.playAudioAria}
                              className={`p-2 rounded-lg transition-colors ${
                                isPlaying
                                  ? 'bg-[#0F5132] text-white'
                                  : `${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`
                              }`}
                            >
                              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleInlineTafsir(a.number)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                                inlineTafsir
                                  ? 'bg-[#0F5132] text-white'
                                  : 'text-[#0F5132] dark:text-[#7BC49A] hover:bg-[#0F5132]/10'
                              }`}
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>{inlineTafsir ? c.hideTafsir : c.readTafsir}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleBookmark(surahMeta.number, surahMeta.name, a.number)}
                              aria-label={c.bookmarkAria}
                              className={`p-2 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                            >
                              {isBookmarked ? (
                                <BookmarkCheck className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A]" />
                              ) : (
                                <Bookmark className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => openDrawer(a, 'note')}
                              aria-label={c.noteAria}
                              title={c.noteAria}
                              className={`p-2 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                            >
                              <Feather className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(
                                  `${a.arabic}\n${effectiveTranslation}\n(QS. ${surahMeta.name} : ${a.number})`
                                );
                                showToast(c.copied);
                              }}
                              aria-label={c.copyAria}
                              className={`p-2 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setShareCardAyah({
                                  surahNumber: surahMeta.number,
                                  surahName: surahMeta.name,
                                  surahArabicName: surahMeta.arabicName,
                                  ayahNumber: a.number,
                                  arabic: a.arabic,
                                  latin: a.latin,
                                  translation: effectiveTranslation,
                                })
                              }
                              aria-label={c.shareAria}
                              className={`hidden sm:inline-flex p-2 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                            >
                              <Share2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => addTahfidzItem(surahMeta.number, surahMeta.name, a.number)}
                              aria-label={c.tahfidzAria}
                              title={c.tahfidzAria}
                              className={`hidden sm:inline-flex p-2 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Signature Flowing Word-by-Word Stage (Borderless & Clickable) */}
                        {showWbw && words.length > 0 ? (() => {
                          const waqfByWordIdx = new Map<number, WaqfInfo[]>();
                          let wCounter = -1;
                          for (const seg of parseAyahWithWaqf(a.arabic)) {
                            if (seg.kind === 'word') {
                              wCounter += 1;
                              if (seg.waqfs.length > 0) {
                                waqfByWordIdx.set(wCounter, [
                                  ...(waqfByWordIdx.get(wCounter) ?? []),
                                  ...seg.waqfs,
                                ]);
                              }
                            } else if (seg.kind === 'waqf' && wCounter >= 0) {
                              waqfByWordIdx.set(wCounter, [
                                ...(waqfByWordIdx.get(wCounter) ?? []),
                                ...seg.waqfs,
                              ]);
                            }
                          }
                          return (
                          <div dir="rtl" className="flex flex-wrap gap-x-2.5 gap-y-5 py-1">
                            {words.map((w, wIdx) => {
                              const isSelected = activeWordForAyah?.position === w.position;
                              const tajwidRule = showTajwid
                                ? highlightTajwidWords(w.arabic)[0]?.rule
                                : 'normal';
                              const waqfsHere = waqfByWordIdx.get(wIdx) ?? [];
                              return (
                                <React.Fragment key={`${a.number}-${w.position}`}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      saveLastRead(surahMeta.number, a.number);
                                      setActiveAyahNum(a.number);
                                      setSelectedWord({ ayahNumber: a.number, word: w });
                                      playWbwWordAudio({
                                        word: w.arabic,
                                        audioUrl: w.audioUrl,
                                        audioRef: wordAudioRef,
                                      });
                                    }}
                                    className={`group flex flex-col items-center px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#0F5132]/12 dark:bg-[#7BC49A]/15 ring-1 ring-[#0F5132]/40'
                                        : 'hover:bg-[#0F5132]/[0.06] dark:hover:bg-[#7BC49A]/[0.08]'
                                    }`}
                                  >
                                    <span
                                      className={`font-arabic ${wbwArabicClass} leading-[1.95] ${
                                        tajwidRule && tajwidRule !== 'normal' ? `tajwid-${tajwidRule}` : ''
                                      }`}
                                    >
                                      {w.arabic}
                                    </span>
                                    {showLatin && w.transliteration && (
                                      <span
                                        dir="ltr"
                                        className="text-[10.5px] italic text-[#0F5132] dark:text-[#8AD1A8] leading-tight mt-0.5"
                                      >
                                        {w.transliteration}
                                      </span>
                                    )}
                                    <span
                                      dir="ltr"
                                      className={`text-[11px] leading-snug max-w-[126px] text-center mt-0.5 ${mutedTextClass} group-hover:text-current`}
                                    >
                                      {w.translation}
                                    </span>
                                  </button>
                                  {waqfsHere.length > 0 && (
                                    <span className="self-center font-arabic text-2xl sm:text-3xl leading-none">
                                      <WaqfBadges waqfs={waqfsHere} language={language} />
                                    </span>
                                  )}
                                </React.Fragment>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => openDrawer(a, 'tafsir')}
                              aria-label={c.fullDetail}
                              title={c.fullDetail}
                              className="self-center font-arabic text-2xl sm:text-3xl text-[#A67C35] dark:text-[#DFC27D] mx-1 px-1 hover:scale-110 transition-transform"
                            >
                              {formatAyahMarker(a.number)}
                            </button>
                          </div>
                          );
                        })() : (
                          <button
                            type="button"
                            onClick={() => openDrawer(a, 'tafsir')}
                            className="w-full text-right rounded-xl px-1 py-1 hover:bg-[#0F5132]/[0.03] dark:hover:bg-[#7BC49A]/[0.04] transition-colors cursor-pointer"
                            title={c.fullDetail}
                          >
                            <p dir="rtl" className={`font-arabic ${arabicSizeClass} leading-[2.35]`}>
                              <WaqfArabicText
                                arabic={a.arabic}
                                language={language}
                                showTajwid={showTajwid}
                              />{' '}
                              <span className="text-[#A67C35] dark:text-[#DFC27D] text-2xl mx-1 select-none">
                                {formatAyahMarker(a.number)}
                              </span>
                            </p>
                          </button>
                        )}

                        {/* Inline Clickable Word Extended Description Bar */}
                        {activeWordForAyah && (
                          <div className={`rounded-xl border ${dividerClass} ${subSurfaceClass} p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-4`}>
                            <div className="flex items-center gap-4 min-w-0">
                              <span className="font-arabic text-3xl text-[#0F5132] dark:text-[#8AD1A8] shrink-0">
                                {activeWordForAyah.arabic}
                              </span>
                              <div className="min-w-0 space-y-0.5">
                                <div className={`flex flex-wrap items-center gap-x-2 text-[11px] ${mutedTextClass}`}>
                                  <span className="tabular-nums">{c.wordIndex(activeWordForAyah.position)}</span>
                                  {(() => {
                                    const rule = highlightTajwidWords(activeWordForAyah.arabic)[0]?.rule;
                                    const meta = rule && rule !== 'normal' ? TAJWID_RULE_LABELS[rule] : null;
                                    if (!meta) return null;
                                    return (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className={`tajwid-${rule} font-medium`}>{meta[language]}</span>
                                      </>
                                    );
                                  })()}
                                </div>
                                <p className="text-sm font-semibold">
                                  {activeWordForAyah.translation || '—'}
                                </p>
                                {activeWordForAyah.transliteration && (
                                  <p className="text-xs italic text-[#0F5132] dark:text-[#8AD1A8]">
                                    {activeWordForAyah.transliteration}
                                  </p>
                                )}
                                {(() => {
                                  const wm = selectedWordMorph[a.number]?.words?.[activeWordForAyah.position];
                                  const firstSeg = wm?.segments.find((s) => s.role === 'stem') ?? wm?.segments[0];
                                  if (!wm || (!wm.root && !wm.lemma && !firstSeg)) return null;
                                  return (
                                    <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] pt-1 ${mutedTextClass}`}>
                                      {wm.root && (
                                        <span>
                                          {language === 'ar' ? 'الجذر:' : language === 'en' ? 'Root:' : 'Akar:'}{' '}
                                          <strong dir="rtl" className="font-arabic text-base text-[#0F5132] dark:text-[#8AD1A8]">
                                            {formatArabicRootSpaced(wm.root)}
                                          </strong>
                                        </span>
                                      )}
                                      {wm.lemma && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span>
                                            {language === 'ar' ? 'الأصل:' : 'Lemma:'}{' '}
                                            <strong dir="rtl" className="font-arabic text-base text-current">
                                              {wm.lemma}
                                            </strong>
                                          </span>
                                        </>
                                      )}
                                      {firstSeg && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span>
                                            {formatPosLabel(firstSeg.partOfSpeech, firstSeg.partOfSpeechAr, language)}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  playWbwWordAudio({
                                    word: activeWordForAyah.arabic,
                                    audioUrl: activeWordForAyah.audioUrl,
                                    audioRef: wordAudioRef,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D1210] border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-medium hover:border-[#0F5132]/50"
                              >
                                <Volume2 className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                                <span>{c.playWord}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openDrawer(a, 'words', undefined, activeWordForAyah.position)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-medium hover:bg-[#0B3E26]"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>{c.inspectRootAi}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedWord(null)}
                                aria-label={c.close}
                                className={`p-1.5 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Clean Readable Transliteration & Translation */}
                        {(showLatin || showTranslation) && (
                          <div className="space-y-2 pt-1">
                            {showLatin && !showWbw && a.latin && (
                              <p className="text-xs sm:text-sm italic text-[#0F5132] dark:text-[#8AD1A8]">
                                {a.latin}
                              </p>
                            )}
                            {showTranslation && effectiveTranslation && (
                              <button
                                type="button"
                                onClick={() => toggleInlineTafsir(a.number)}
                                className="block w-full text-start group"
                              >
                                <p
                                  dir={activeTransMeta?.rtl ? 'rtl' : 'ltr'}
                                  className={`${transTextClass} leading-relaxed max-w-[70ch] ${
                                    activeTransMeta?.rtl ? 'font-arabic text-xl leading-[2]' : ''
                                  } ${isSepia ? 'text-[#3A3124]' : 'text-[#2D3B34] dark:text-[#D1DDD6]'}`}
                                >
                                  {effectiveTranslation}
                                </p>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openDrawer(a, 'tafsir')}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132] dark:text-[#7BC49A] hover:underline underline-offset-4 pt-0.5"
                            >
                              <span>{c.fullDetail}</span>
                              <span aria-hidden="true">{language === 'ar' ? '←' : '→'}</span>
                            </button>
                          </div>
                        )}

                        {/* Inline Expandable Tafsir (Right Under Ayah) */}
                        {inlineTafsir && (
                          <div className={`mt-3 rounded-2xl border ${dividerClass} ${subSurfaceClass} p-4 sm:p-5 space-y-3`}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                                  {activeTafsirMeta?.label}
                                </span>
                                {inlineTafsir.author && (
                                  <>
                                    <span aria-hidden="true" className={mutedTextClass}>·</span>
                                    <span className={mutedTextClass}>{inlineTafsir.author}</span>
                                  </>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                {inlineTafsir.paragraphs.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(inlineTafsir.paragraphs.join('\n\n'));
                                      showToast(c.copied);
                                    }}
                                    aria-label={c.copyAria}
                                    className={`p-1.5 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => toggleInlineTafsir(a.number)}
                                  aria-label={c.hideTafsir}
                                  className={`p-1.5 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                                >
                                  <ChevronUp className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {inlineTafsir.loading ? (
                              <div className={`py-4 flex items-center gap-2 text-xs ${mutedTextClass}`}>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>{c.loadingTafsir}</span>
                              </div>
                            ) : inlineTafsir.paragraphs.length === 0 ? (
                              <p className={`text-xs ${mutedTextClass}`}>{c.noTafsir}</p>
                            ) : (
                              <div
                                dir={inlineTafsir.rtl ? 'rtl' : 'ltr'}
                                className={`space-y-2.5 leading-relaxed ${
                                  inlineTafsir.rtl
                                    ? 'font-arabic text-lg leading-[2.1] text-right'
                                    : `${transTextClass} max-w-[70ch]`
                                }`}
                              >
                                {inlineTafsir.paragraphs.slice(0, 3).map((para, idx) => (
                                  <p key={idx}>{para}</p>
                                ))}
                              </div>
                            )}

                            <div className={`pt-2 border-t ${dividerClass} flex flex-wrap items-center justify-between gap-2`}>
                              <button
                                type="button"
                                onClick={() => openDrawer(a, 'tafsir')}
                                className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:underline underline-offset-4"
                              >
                                {c.fullDetail} {language === 'ar' ? '←' : '→'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openDrawer(a, 'words')}
                                className={`text-xs font-medium ${mutedTextClass} hover:text-[#0F5132] dark:hover:text-[#7BC49A]`}
                              >
                                {c.openWordDrawer}
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>

                {/* Calm Previous / Next Surah Footer */}
                <div className={`mt-6 pt-6 border-t ${dividerClass} flex items-center justify-between gap-4`}>
                  <button
                    type="button"
                    disabled={surahMeta.number <= 1}
                    onClick={() => {
                      setActiveSurah(Math.max(1, surahMeta.number - 1));
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#DCE3DD] dark:border-[#24302A] text-xs font-medium hover:border-[#0F5132]/50 disabled:opacity-35 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                    <span>
                      {surahMeta.number > 1
                        ? SURAHS[surahMeta.number - 2]?.name ?? c.prevSurah
                        : c.prevSurah}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={surahMeta.number >= 114}
                    onClick={() => {
                      setActiveSurah(Math.min(114, surahMeta.number + 1));
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#DCE3DD] dark:border-[#24302A] text-xs font-medium hover:border-[#0F5132]/50 disabled:opacity-35 transition-colors"
                  >
                    <span>
                      {surahMeta.number < 114
                        ? SURAHS[surahMeta.number]?.name ?? c.nextSurah
                        : c.nextSurah}
                    </span>
                    <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          /* Serene 604-Page Madani Mushaf Mode */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={mushafPage <= 1}
                  onClick={() => setMushafPage((p) => Math.max(1, p - 1))}
                  className={`p-2 rounded-lg border ${dividerClass} hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-35`}
                >
                  <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Math.min(604, Math.max(1, Number(mushafPageInput) || 1));
                    setMushafPage(n);
                    setMushafPageInput(String(n));
                  }}
                  className="inline-flex items-center gap-1.5 text-xs"
                >
                  <span className={mutedTextClass}>{c.page}</span>
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={mushafPageInput}
                    onChange={(e) => setMushafPageInput(e.target.value)}
                    className={`w-16 rounded-lg border ${dividerClass} bg-transparent px-2 py-1 text-center font-mono tabular-nums`}
                  />
                  <span className={`font-mono ${mutedTextClass}`}>/ 604</span>
                </form>
                <button
                  type="button"
                  disabled={mushafPage >= 604}
                  onClick={() => setMushafPage((p) => Math.min(604, p + 1))}
                  className={`p-2 rounded-lg border ${dividerClass} hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-35`}
                >
                  <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              </div>

              <div className={`flex items-center gap-3 text-xs ${mutedTextClass}`}>
                <select
                  aria-label={c.juz}
                  value={(() => {
                    let j = 1;
                    for (let i = 0; i < JUZ_START_PAGES.length; i++) {
                      if (mushafPage >= JUZ_START_PAGES[i]) j = i + 1;
                    }
                    return j;
                  })()}
                  onChange={(e) => setMushafPage(JUZ_START_PAGES[Number(e.target.value) - 1] ?? 1)}
                  className={`rounded-lg border ${dividerClass} bg-transparent px-2.5 py-1.5 font-medium`}
                >
                  {JUZ_START_PAGES.map((pg, idx) => (
                    <option key={idx + 1} value={idx + 1} className="text-[#17211C] bg-white">
                      {c.juz} {idx + 1} · {pg}
                    </option>
                  ))}
                </select>
                <span>
                  {mushafSource === 'online'
                    ? c.sourceOnline
                    : mushafSource === 'cache'
                      ? c.sourceCache
                      : c.sourceOffline}
                </span>
              </div>
            </div>

            <div
              onTouchStart={(e) => {
                swipeStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = swipeStartXRef.current;
                swipeStartXRef.current = null;
                if (startX === null) return;
                const dx = (e.changedTouches[0]?.clientX ?? startX) - startX;
                if (Math.abs(dx) < 60) return;
                if (dx > 0) setMushafPage((p) => Math.min(604, p + 1));
                else setMushafPage((p) => Math.max(1, p - 1));
              }}
              className={`rounded-2xl border ${dividerClass} p-6 sm:p-10 min-h-[420px] ${
                isSepia ? 'bg-[#F5EEDD]' : isClean ? 'bg-[#FFFEFC]' : 'bg-[#FFFEFA] dark:bg-[#111815]'
              }`}
            >
              {mushafLoading ? (
                <div className={`py-20 flex items-center justify-center gap-2 text-sm ${mutedTextClass}`}>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{c.page} {mushafPage}…</span>
                </div>
              ) : (
                <div dir="rtl" className="space-y-4">
                  <p className={`font-arabic ${arabicSizeClass} text-right leading-[2.7]`}>
                    {mushafAyahs.map((a, idx) => {
                      const startsSurah =
                        idx === 0 || mushafAyahs[idx - 1].surahNumber !== a.surahNumber;
                      const showMushafBismillah =
                        startsSurah && a.number === 1 && a.surahNumber !== 1 && a.surahNumber !== 9;
                      const cleanArabic = stripLeadingBismillah(a.arabic, a.surahNumber, a.number);
                      return (
                        <React.Fragment key={`${a.surahNumber}-${a.number}`}>
                          {startsSurah && (
                            <span className="block my-4 py-2 px-4 rounded-xl bg-[#0F5132]/[0.07] dark:bg-[#7BC49A]/[0.1] text-center font-arabic text-2xl text-[#0F5132] dark:text-[#8AD1A8]">
                              {a.surahArabicName || a.surahName}
                            </span>
                          )}
                          {showMushafBismillah && (
                            <span className="block text-center font-arabic text-2xl leading-[2.2] mb-2">
                              بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
                            </span>
                          )}
                          <span
                            onClick={() => {
                              setActiveSurah(a.surahNumber);
                              const placeholder: AyahData = {
                                number: a.number,
                                arabic: cleanArabic,
                                latin: '',
                                translation: '',
                              };
                              openDrawer(placeholder, 'tafsir', {
                                number: a.surahNumber,
                                name: a.surahName,
                              });
                              fetchSurahAyahs(a.surahNumber).then((res) => {
                                const match = res.ayahs.find((x) => x.number === a.number);
                                if (match) setDrawerAyah(match);
                              });
                            }}
                            title={c.fullDetail}
                            className="cursor-pointer hover:bg-[#0F5132]/10 dark:hover:bg-[#7BC49A]/15 rounded px-1 transition-colors"
                          >
                            <WaqfArabicText
                              arabic={cleanArabic}
                              language={language}
                              showTajwid={showTajwid}
                            />{' '}
                            <span className="text-[#A67C35] dark:text-[#DFC27D] text-2xl mx-1 select-none">
                              {formatAyahMarker(a.number)}
                            </span>
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Floating Audio Mini-Player (Only Visible While Playing) */}
      {playingAyahNum !== null && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-md shadow-xl px-4 py-2.5 flex items-center justify-between gap-3 ${
            isFullscreen ? 'bottom-6' : 'bottom-16 lg:bottom-6'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">
              {surahMeta.name} : {playingAyahNum}
            </p>
            <p className={`text-[11px] truncate ${mutedTextClass}`}>
              {activeQari?.shortName ?? 'Alafasy'}
              {repeatCount !== 1
                ? ` · ${repeatCount === 'inf' ? `${loopIter + 1}/∞` : `${loopIter + 1}/${repeatCount}`}`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={playingAyahNum <= 1}
              onClick={() => playAyahSequence(Math.max(1, playingAyahNum - 1))}
              aria-label="Previous ayah"
              className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-35"
            >
              <SkipBack className="w-4 h-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={stopAudio}
              aria-label={c.stopAudioAria}
              className="p-2 rounded-full bg-[#0F5132] text-white hover:bg-[#0B3E26]"
            >
              <Pause className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={playingAyahNum >= ayahs.length}
              onClick={() => playAyahSequence(Math.min(ayahs.length, playingAyahNum + 1))}
              aria-label="Next ayah"
              className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-35"
            >
              <SkipForward className="w-4 h-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={stopAudio}
              aria-label={c.close}
              className={`p-1.5 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Auto-Hiding Start Slide-Over: Surah / Juz / Page Navigator */}
      {navOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            onClick={() => setNavOpen(false)}
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 w-80 max-w-[88vw] h-full bg-white dark:bg-[#131A17] border-e border-[#E3E9E4] dark:border-[#24302A] shadow-2xl flex flex-col">
            <div className="px-4 py-3.5 border-b border-[#E3E9E4] dark:border-[#212C27] flex items-center justify-between">
              <h3 className="text-sm font-semibold">{c.navigator}</h3>
              <button
                type="button"
                onClick={() => setNavOpen(false)}
                aria-label={c.close}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 pt-3 pb-2">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#EEF2EE] dark:bg-[#19221E] text-xs">
                {(['surah', 'juz', 'page'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setNavTab(t)}
                    className={`py-1.5 rounded-md font-medium transition-colors ${
                      navTab === t
                        ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                        : 'text-[#5E6E66] dark:text-[#8FA097]'
                    }`}
                  >
                    {t === 'surah' ? c.surahs : t === 'juz' ? c.juz : c.page}
                  </button>
                ))}
              </div>
            </div>

            {navTab === 'surah' && (
              <div className="flex-1 flex flex-col min-h-0 px-4 pb-4 space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#5E6E66] absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={c.searchSurah}
                    className="w-full rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0D1210] ps-9 pe-3 py-2 text-xs"
                  />
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-[#F0F3F0] dark:divide-[#1E2823]">
                  {filteredSurahs.map((s) => (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() => {
                        setActiveSurah(s.number);
                        setMode('list');
                        setNavOpen(false);
                      }}
                      className={`w-full py-2.5 px-2 flex items-center justify-between text-start rounded-lg transition-colors ${
                        s.number === activeSurah
                          ? 'bg-[#E8F1EC] dark:bg-[#173024]'
                          : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-xs tabular-nums text-[#5E6E66] dark:text-[#8FA097] w-6 shrink-0">
                          {s.number}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{s.name}</p>
                          <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] truncate">
                            {s.meaningId} · {s.ayahCount}
                          </p>
                        </div>
                      </div>
                      <span className="font-arabic text-lg text-[#0F5132] dark:text-[#7BC49A] shrink-0">
                        {s.arabicName}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {navTab === 'juz' && (
              <div className="flex-1 overflow-y-auto p-4 grid grid-cols-3 gap-2 content-start">
                {JUZ_START_PAGES.map((pg, idx) => (
                  <button
                    key={idx + 1}
                    type="button"
                    onClick={() => {
                      setMushafPage(pg);
                      setMode('mushaf');
                      setNavOpen(false);
                    }}
                    className="py-2.5 px-2 rounded-xl border border-[#DCE3DD] dark:border-[#24302A] hover:border-[#0F5132]/50 hover:bg-[#E8F1EC]/50 dark:hover:bg-[#173024]/50 text-center transition-colors"
                  >
                    <span className="block text-xs font-semibold tabular-nums">{c.juz} {idx + 1}</span>
                    <span className="block text-[10px] text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                      {c.page} {pg}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {navTab === 'page' && (
              <div className="p-4 space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Math.min(604, Math.max(1, Number(mushafPageInput) || 1));
                    setMushafPage(n);
                    setMode('mushaf');
                    setNavOpen(false);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={mushafPageInput}
                    onChange={(e) => setMushafPageInput(e.target.value)}
                    placeholder="1 - 604"
                    className="flex-1 rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26]"
                  >
                    {c.goToPage}
                  </button>
                </form>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 50, 106, 208, 293, 440, 534, 582, 604].map((pg) => (
                    <button
                      key={pg}
                      type="button"
                      onClick={() => {
                        setMushafPage(pg);
                        setMode('mushaf');
                        setNavOpen(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DD] dark:border-[#24302A] text-xs font-mono tabular-nums hover:border-[#0F5132]/50"
                    >
                      {pg}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Auto-Hiding End Side Panel: Reader Configurations */}
      {configOpen && (
        <div className={`fixed inset-0 z-50 flex justify-end ${configPinned ? 'pointer-events-none' : ''}`}>
          {!configPinned && (
            <div
              onClick={() => setConfigOpen(false)}
              className="fixed inset-0 bg-black/25 backdrop-blur-[1px]"
            />
          )}
          <aside
            onMouseEnter={cancelConfigHide}
            onMouseLeave={scheduleConfigHide}
            className="pointer-events-auto relative z-10 w-80 max-w-[90vw] h-full bg-white dark:bg-[#131A17] border-s border-[#E3E9E4] dark:border-[#24302A] shadow-2xl flex flex-col"
          >
            <div className="px-5 py-3.5 border-b border-[#E3E9E4] dark:border-[#212C27] flex items-center justify-between">
              <h3 className="text-sm font-semibold">{c.settings}</h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setConfigPinned((p) => !p)}
                  title={configPinned ? c.unpinPanel : c.pinPanel}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                    configPinned
                      ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                      : 'text-[#5E6E66] dark:text-[#8FA097] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  {configPinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{configPinned ? c.pinPanel : c.unpinPanel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfigOpen(false)}
                  aria-label={c.close}
                  className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 text-xs">
              {/* Reading Display Toggles */}
              <section className="space-y-2.5">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                  {c.displaySection}
                </p>
                {[
                  { label: c.wbw, checked: showWbw, onChange: setShowWbw },
                  { label: c.latin, checked: showLatin, onChange: setShowLatin },
                  { label: c.trans, checked: showTranslation, onChange: setShowTranslation },
                  { label: c.tajwid, checked: showTajwid, onChange: setShowTajwid },
                  {
                    label: c.inlineTafsirDefault,
                    checked: inlineTafsirDefault,
                    onChange: setInlineTafsirDefault,
                  },
                ].map((item) => (
                  <label
                    key={item.label}
                    className="flex items-center justify-between py-1 cursor-pointer select-none"
                  >
                    <span className="text-[13px] text-[#27342E] dark:text-[#D1DDD6]">
                      {item.label}
                    </span>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.onChange(e.target.checked)}
                      className="w-4 h-4 accent-[#0F5132]"
                    />
                  </label>
                ))}
              </section>

              {/* Editions */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823] space-y-3">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                  {c.editionsSection}
                </p>
                <div className="space-y-1">
                  <label className="block text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    {c.transEdition}
                  </label>
                  <select
                    value={translationEdition}
                    onChange={(e) => setTranslationEdition(e.target.value as TranslationEditionId)}
                    className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2.5 py-2 text-xs font-medium"
                  >
                    {TRANSLATION_EDITIONS.map((ed) => (
                      <option key={ed.id} value={ed.id}>
                        {ed.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    {c.tafsirEdition}
                  </label>
                  <select
                    value={tafsirEdition}
                    onChange={(e) => setTafsirEdition(e.target.value as TafsirEditionId)}
                    className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2.5 py-2 text-xs font-medium"
                  >
                    <optgroup label="Bahasa Indonesia">
                      {TAFSIR_EDITIONS.filter((e) => e.lang === 'id').map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="English Classical">
                      {TAFSIR_EDITIONS.filter((e) => e.lang === 'en').map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="العربية — التفاسير">
                      {TAFSIR_EDITIONS.filter((e) => e.lang === 'ar').map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.label}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              </section>

              {/* Typography & Comfort */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823] space-y-3.5">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                  {c.typographySection}
                </p>

                <div className="flex items-center justify-between">
                  <span className="text-[13px]">{c.arabicSize}</span>
                  <div className="inline-flex items-center rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setArabicScale((v) => Math.max(1, v - 1))}
                      className="px-2.5 py-1.5 hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      A−
                    </button>
                    <span className="px-2 font-mono tabular-nums text-[11px]">{arabicScale}/4</span>
                    <button
                      type="button"
                      onClick={() => setArabicScale((v) => Math.min(4, v + 1))}
                      className="px-2.5 py-1.5 hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      A+
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[13px]">{c.transSize}</span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#EEF2EE] dark:bg-[#19221E]">
                    {(['sm', 'md', 'lg'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setTransSize(sz)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase ${
                          transSize === sz
                            ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                            : 'text-[#5E6E66] dark:text-[#8FA097]'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[13px]">{c.columnWidth}</span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#EEF2EE] dark:bg-[#19221E]">
                    {(['narrow', 'wide'] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setColumnWidth(w)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                          columnWidth === w
                            ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                            : 'text-[#5E6E66] dark:text-[#8FA097]'
                        }`}
                      >
                        {w === 'narrow' ? c.narrow : c.wide}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[13px]">{c.paperTheme}</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'auto' as const, label: c.themeAuto, swatch: 'bg-[#FAFBF9] dark:bg-[#0D1210]' },
                      { id: 'clean' as const, label: c.themeClean, swatch: 'bg-white' },
                      { id: 'sepia' as const, label: c.themeSepia, swatch: 'bg-[#F8F3E8]' },
                    ]).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaperTheme(opt.id)}
                        className={`flex flex-col items-center gap-1 py-2 rounded-xl border text-[11px] font-medium transition-colors ${
                          paperTheme === opt.id
                            ? 'border-[#0F5132] text-[#0F5132] dark:text-[#7BC49A]'
                            : 'border-[#DCE3DD] dark:border-[#24302A]'
                        }`}
                      >
                        <span className={`w-6 h-4 rounded border border-black/15 ${opt.swatch}`} />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Audio & Qari */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823] space-y-3">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                  {c.audioSection}
                </p>
                <div className="space-y-1">
                  <label className="block text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.qari}</label>
                  <select
                    value={prefs.qari}
                    onChange={(e) => updatePref('qari', e.target.value as QariId)}
                    className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2.5 py-2 text-xs font-medium"
                  >
                    {QARI_OPTIONS.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[13px]">{c.repeat}</span>
                  <select
                    value={String(repeatCount)}
                    onChange={(e) => {
                      const v = e.target.value;
                      setRepeatCount(v === 'inf' ? 'inf' : (Number(v) as 1 | 3 | 5));
                    }}
                    className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2.5 py-1 text-xs font-mono"
                  >
                    <option value="1">1x</option>
                    <option value="3">3x</option>
                    <option value="5">5x</option>
                    <option value="inf">∞</option>
                  </select>
                </div>
                <label className="flex items-center justify-between py-1 cursor-pointer select-none">
                  <span className="text-[13px]">{c.autoNext}</span>
                  <input
                    type="checkbox"
                    checked={prefs.autoPlayNext}
                    onChange={(e) => updatePref('autoPlayNext', e.target.checked)}
                    className="w-4 h-4 accent-[#0F5132]"
                  />
                </label>
              </section>

              {/* Waqf Legend */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823]">
                <WaqfLegendStrip language={language} compact />
              </section>

              {/* Quick Links */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823] space-y-2">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                  {c.quickLinks}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setConfigOpen(false);
                    setTajwidGuideOpen(true);
                  }}
                  className="w-full py-2 px-3 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-medium text-start hover:border-[#0F5132]/50 inline-flex items-center gap-2"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                  <span>{c.tajwidGuide}</span>
                </button>
                {lastReadSurah > 0 && (lastReadSurah !== activeSurah || lastReadAyah > 1) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSurah(lastReadSurah);
                      setMode('list');
                      setConfigOpen(false);
                      window.setTimeout(() => scrollToAyah(lastReadAyah), 350);
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-medium text-start inline-flex items-center gap-2"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>
                      {c.resumeRead}: {SURAHS.find((s) => s.number === lastReadSurah)?.name ?? lastReadSurah}:
                      {lastReadAyah}
                    </span>
                  </button>
                )}
              </section>
            </div>
          </aside>
        </div>
      )}

      {/* Full Slide-Over Tafsir, Word-by-Word & Quick Note Drawer */}
      <TafsirWordModal
        open={drawerOpen}
        surahNumber={drawerSurah?.number ?? surahMeta.number}
        surahName={drawerSurah?.name ?? surahMeta.name}
        ayah={drawerAyah}
        wbwWords={drawerAyah ? wbwMap[drawerAyah.number] ?? [] : []}
        initialTab={drawerTab}
        initialEditionId={tafsirEdition}
        initialSelectedWordPos={drawerWordPos}
        qariId={prefs.qari}
        translationText={
          drawerAyah ? translationMap[drawerAyah.number] || drawerAyah.translation : undefined
        }
        onNavigateAyah={(targetSurah, targetAyah) => {
          setDrawerOpen(false);
          setMode('list');
          if (targetSurah === activeSurah) {
            scrollToAyah(targetAyah);
          } else {
            setActiveSurah(targetSurah);
            window.setTimeout(() => scrollToAyah(targetAyah), 450);
          }
        }}
        onClose={() => setDrawerOpen(false)}
      />

      <AyahCardModal ayah={shareCardAyah} onClose={() => setShareCardAyah(null)} />
      <TajwidGuideModal open={tajwidGuideOpen} onClose={() => setTajwidGuideOpen(false)} />
    </div>
  );
};
