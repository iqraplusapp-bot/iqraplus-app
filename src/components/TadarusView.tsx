import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  History,
  Loader2,
  Maximize2,
  Menu,
  Mic,
  Minimize2,
  Moon,
  Pause,
  Pin,
  PinOff,
  Play,
  Repeat,
  RotateCcw,
  Search,
  Send,
  Share2,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { fetchMushafPage, fetchSurahAyahs, stripLeadingBismillah, type MushafPageAyah } from '../lib/quranApi';
import type { AyahData } from '../data/quranOffline';
import type { EngineResult } from '../lib/tajweedEngine';
import {
  formatAyahMarker,
  highlightTajwidWords,
  isStandaloneWaqfToken,
  splitWordAndWaqf,
  TAJWID_LEGEND,
  toArabicDigits,
} from '../lib/tajwid';
import { WaqfBadges, WaqfLegendStrip } from './WaqfGlyph';
import {
  buildQuranWordOrdinals,
  countEngineFlags,
  getEngineFlaggedWordMap,
  getWordHighlightStatus,
  MUSHAF_HIGHLIGHT_CLASSES,
  type MushafWordHighlight,
} from '../lib/wordHighlight';
import { parseNabrWordKey } from '../lib/nabrTracker';
import { NabrTahsinPanel, type NabrTahsinPanelHandle, type NabrWordHighlightState } from './NabrTahsinPanel';
import { TajweedFormerPanel, type TajweedFormerPanelHandle } from './TajweedFormerPanel';
import { TilawaTahsinPanel, type TilawaTahsinPanelHandle, type TilawaWordHighlightState } from './TilawaTahsinPanel';
import { parseTilawaWordKey } from '../lib/tilawaClient';
import {
  TahsinFeedbackOrchestrator,
  type OrchestratorSnapshot,
} from '../lib/tahsinFeedbackOrchestrator';
import {
  accuracyHintToScore,
  GeminiTahsinCoach,
  type GeminiTahsinFeedback,
  type GeminiTahsinFocusPoint,
} from './GeminiTahsinCoach';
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

const MISTAKE_LOG_STORAGE_KEY = 'iqraplus_tahsin_mistakes_v1';
const ENGINE_PREF_STORAGE_KEY = 'iqraplus_tadarus_engine_v1';
const AUTO_KHATAM_STORAGE_KEY = 'iqraplus_tadarus_auto_khatam_v1';
const STUDIO_MODE_STORAGE_KEY = 'iqraplus_tadarus_mode_v1';
const READING_HISTORY_STORAGE_KEY = 'iqraplus_tadarus_history_v1';

const JUZ_START_PAGES = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
  201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

const BISMILLAH_TEXT = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

type StudioMode = 'focus' | 'live' | 'mushaf';
type PaperTheme = 'auto' | 'clean' | 'sepia';
type MeasureWidth = 'compact' | 'comfortable' | 'wide';
type TahsinEngineChoice = 'gemini' | 'quranlab' | 'nabr' | 'tilawa';

function loadStudioModePref(): StudioMode {
  try {
    const raw = localStorage.getItem(STUDIO_MODE_STORAGE_KEY);
    if (raw === 'focus' || raw === 'live' || raw === 'mushaf') return raw;
    return 'focus';
  } catch {
    return 'focus';
  }
}

interface ReadingHistoryItem {
  id: string;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  mushafPage: number;
  mode: StudioMode;
  visitedAt: string; // ISO string
}

function loadReadingHistory(): ReadingHistoryItem[] {
  try {
    const raw = localStorage.getItem(READING_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
  } catch {
    return [];
  }
}

function saveReadingHistory(items: ReadingHistoryItem[]) {
  try {
    localStorage.setItem(READING_HISTORY_STORAGE_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // ignore storage quota errors
  }
}

function formatRelativeTime(iso: string, lang: AppLanguage): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return lang === 'en' ? 'Just now' : lang === 'ar' ? 'الآن' : 'Baru saja';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return lang === 'en' ? `${mins}m ago` : lang === 'ar' ? `منذ ${mins} د` : `${mins} mnt lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === 'en' ? `${hrs}h ago` : lang === 'ar' ? `منذ ${hrs} س` : `${hrs} jam lalu`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return lang === 'en' ? `${days}d ago` : lang === 'ar' ? `منذ ${days} ي` : `${days} hari lalu`;
  return iso.slice(0, 10);
}

interface PracticeMistakeItem {
  id: string;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  word: string;
  aspect: GeminiTahsinFocusPoint['aspect'];
  tip: string;
  createdAt: string;
  source?: 'gemini' | 'quranlab' | 'nabr' | 'tilawa' | 'drill';
  repeatCount?: number;
}

interface SessionResumeData {
  surahNumber: number;
  surahName: string;
  fromAyah: number;
  toAyah: number;
  pagesRead: number;
  juz: number;
  engineLabel: string;
  badgeText: string;
  tone: 'kuat' | 'baik' | 'perlu_latihan';
  durationSec: number;
  wordsFollowed: number;
  totalWords: number;
  summary: string;
  heardTranscript?: string;
  focusPoints: GeminiTahsinFocusPoint[];
  practiceTip?: string;
  recordedUrl?: string | null;
  canLogKhatam: boolean;
}

function loadMistakeLog(): PracticeMistakeItem[] {
  try {
    const raw = localStorage.getItem(MISTAKE_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveMistakeLog(items: PracticeMistakeItem[]) {
  try {
    localStorage.setItem(MISTAKE_LOG_STORAGE_KEY, JSON.stringify(items.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

function loadEnginePref(): TahsinEngineChoice | null {
  try {
    const raw = localStorage.getItem(ENGINE_PREF_STORAGE_KEY);
    if (raw === 'quranlab' || raw === 'gemini' || raw === 'nabr' || raw === 'tilawa') return raw;
    return null;
  } catch {
    return null;
  }
}

function loadAutoKhatamPref(): boolean {
  try {
    const raw = localStorage.getItem(AUTO_KHATAM_STORAGE_KEY);
    return raw === 'false' ? false : true;
  } catch {
    return true;
  }
}

function normalizeArabicMatch(raw: string): string {
  return raw
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s.,;:!?()[\]{}«»۝۞۩]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

function arabicSkeleton(norm: string): string {
  // Collapse medial alif/hamza/ya-hamza differences between Uthmani mushaf and Imla'ei ASR
  if (norm.length <= 2) return norm;
  return norm[0] + norm.slice(1).replace(/[ااء]/g, '');
}

function isArabicTokenMatch(targetNorm: string, spokenNorm: string): boolean {
  if (!targetNorm || !spokenNorm) return false;
  if (targetNorm === spokenNorm) return true;
  if (targetNorm.length >= 3 && spokenNorm.length >= 3) {
    if (targetNorm.includes(spokenNorm) || spokenNorm.includes(targetNorm)) return true;
    const tSkel = arabicSkeleton(targetNorm);
    const sSkel = arabicSkeleton(spokenNorm);
    if (tSkel.length >= 2 && sSkel.length >= 2 && tSkel === sSkel) return true;
    // Allow minor prefix mismatch like و / ف / ل / ب when core matches cleanly
    const tNoPrefix = targetNorm.replace(/^[وفلب]/, '');
    const sNoPrefix = spokenNorm.replace(/^[وفلب]/, '');
    if (tNoPrefix.length >= 3 && sNoPrefix.length >= 3 && tNoPrefix === sNoPrefix) return true;
  }
  return false;
}

const HIGHLIGHT_CLASS: Record<MushafWordHighlight, string> = MUSHAF_HIGHLIGHT_CLASSES;

const WordHighlightLegend: React.FC<{ language: AppLanguage; className?: string }> = ({
  language,
  className,
}) => {
  const label = (en: string, ar: string, id: string) =>
    language === 'en' ? en : language === 'ar' ? ar : id;
  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] ${className ?? ''}`}
    >
      <span className="inline-flex items-center gap-1.5">
        <mark className="inline-block w-3 h-3 rounded-xs bg-emerald-100 dark:bg-emerald-900/60" />
        <span>{label('Correct', 'صحيحة', 'Benar')}</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <mark className="inline-block w-3 h-3 rounded-xs bg-sky-100 dark:bg-sky-900/60 ring-1 ring-sky-500 dark:ring-sky-400" />
        <span>{label('Following', 'جارٍ التتبع', 'Diikuti')}</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <mark className="inline-block w-3 h-3 rounded-xs bg-orange-100 dark:bg-orange-900/60 underline decoration-dotted decoration-orange-600" />
        <span>{label('Skipped', 'متروك', 'Terlewat')}</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <mark className="inline-block w-3 h-3 rounded-xs bg-rose-100 dark:bg-rose-900/60 underline decoration-wavy decoration-rose-600" />
        <span>{label('Needs review', 'للمراجعة', 'Perlu latihan')}</span>
      </span>
    </div>
  );
};

const COPY: Record<
  AppLanguage,
  {
    navigator: string;
    searchPlaceholder: string;
    tabSurah: string;
    tabJuz: string;
    tabPage: string;
    juzLabel: (n: number) => string;
    mode1: string;
    mode7: string;
    modeMushaf: string;
    viewModeSection: string;
    pageLabel: string;
    prevPage: string;
    nextPage: string;
    mushafLoading: (n: number) => string;
    mushafTapHint: string;
    sourceOnline: string;
    sourceCache: string;
    sourceOffline: string;
    tabTahsin: string;
    tabKhatam: string;
    historyBtn: string;
    historyDrawerTitle: string;
    historyTabRecent: string;
    historyTabKhatam: string;
    historyTabTahsin: string;
    historyRecentEmpty: string;
    startModalTitle: string;
    startModalSub: string;
    startResumeKhatam: string;
    startResumeRecent: string;
    startResumeHintEmpty: string;
    startFreshTitle: string;
    startFreshDesc: string;
    startChooseOther: string;
    startRandomTitle: string;
    startRandomDesc: string;
    startQuickBtn: string;
    popupPageBtn: string;
    popupAyahBtn: string;
    popupPageTitle: string;
    popupAyahTitle: string;
    settings: string;
    pinPanel: string;
    unpinPanel: string;
    close: string;
    fullscreen: string;
    exitFullscreen: string;
    engineSection: string;
    proLockedNote: string;
    engineGemini: string;
    engineGeminiDesc: string;
    engineTf: string;
    engineTfDesc: string;
    engineTilawa: string;
    engineTilawaDesc: string;
    engineNabr: string;
    engineNabrDesc: string;
    liveModeLabel: string;
    autoKhatamLabel: string;
    displaySection: string;
    wbw: string;
    latin: string;
    trans: string;
    tajwid: string;
    autoNext: string;
    themeSection: string;
    themeAuto: string;
    themeClean: string;
    themeSepia: string;
    arabicSize: string;
    widthLabel: string;
    widthCompact: string;
    widthComfort: string;
    widthWide: string;
    audioSection: string;
    repeatLabel: string;
    timerOff: string;
    toolsSection: string;
    tajwidGuide: string;
    resetHighlight: string;
    ayahRange: (a: number, b: number) => string;
    ayahSingle: (a: number) => string;
    tapWordHint: string;
    prevAyah: string;
    nextAyah: string;
    openEnginePanel: string;
    hide: string;
    autoKhatamTitle: string;
    autoKhatamDesc: string;
    autoKhatamSave: string;
    autoKhatamLater: string;
    autoKhatamSaved: string;
    practiceLogTitle: string;
    practiceLogEmpty: string;
    clearLog: string;
    historyTitle: string;
    historyEmpty: string;
    sendQueueTitle: string;
    sendQueueEmpty: string;
    notePlaceholder: string;
    sending: string;
    sendQueueBtn: string;
    joinFirst: string;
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
    audioOffline: string;
    audioFailed: string;
  }
> = {
  id: {
    navigator: 'Daftar Surah',
    searchPlaceholder: 'Cari surah atau nomor…',
    tabSurah: 'Surah',
    tabJuz: 'Juz',
    tabPage: 'Halaman',
    juzLabel: (n) => `Juz ${n}`,
    mode1: '1 Ayat',
    mode7: 'Semua Ayat',
    modeMushaf: 'Mushaf',
    viewModeSection: 'Tampilan Halaman',
    pageLabel: 'Hal',
    prevPage: 'Halaman sebelumnya',
    nextPage: 'Halaman berikutnya',
    mushafLoading: (n) => `Memuat halaman ${n}…`,
    mushafTapHint: 'Ketuk kata Arab untuk mendengar pelafalan & memilih fokus ayat',
    sourceOnline: 'Online',
    sourceCache: 'Cache',
    sourceOffline: 'Offline',
    tabTahsin: 'Bacaan Live',
    tabKhatam: 'Khatam',
    historyBtn: 'Riwayat',
    historyDrawerTitle: 'Riwayat Bacaan',
    historyTabRecent: 'Terakhir Dibaca',
    historyTabKhatam: 'Setoran Khatam',
    historyTabTahsin: 'Latihan Tahsin',
    historyRecentEmpty: 'Belum ada riwayat bacaan tercatat.',
    startModalTitle: 'Mulai Tadarus Studio',
    startModalSub: 'Pilih titik bacaan untuk memulai sesi hari ini.',
    startResumeKhatam: 'Lanjutkan dari Setoran Khatam',
    startResumeRecent: 'Lanjutkan Bacaan Terakhir',
    startResumeHintEmpty: 'Belum ada setoran khatam tercatat — mulai dari awal.',
    startFreshTitle: 'Mulai Baru',
    startFreshDesc: 'Mulai dari QS. Al-Fatihah : 1 (Halaman 1).',
    startChooseOther: 'Pilih surah atau halaman lain',
    startRandomTitle: 'Acak / Random',
    startRandomDesc: 'Buka halaman atau ayat acak untuk latihan spontan.',
    startQuickBtn: 'Menu Mulai',
    popupPageBtn: 'Pop-up Halaman',
    popupAyahBtn: 'Pop-up Ayat',
    popupPageTitle: 'Tampilan Penuh Halaman',
    popupAyahTitle: 'Tampilan Penuh Ayat',
    settings: 'Pengaturan',
    pinPanel: 'Sematkan',
    unpinPanel: 'Sembunyi otomatis',
    close: 'Tutup',
    fullscreen: 'Layar penuh',
    exitFullscreen: 'Keluar layar penuh',
    engineSection: 'Mesin AI Tahsin',
    proLockedNote: 'Akun Pro/Admin aktif · Bebas pilih Nabr Live, TajweedFormer, Tilawa (Offline), atau AI Coach (Gemini).',
    engineGemini: 'AI Coach (Gemini)',
    engineGeminiDesc: 'Analisis audio fleksibel & saran latihan hangat (default gratis).',
    engineTf: 'TajweedFormer',
    engineTfDesc: 'Mesin akustik lokal Quran Lab di perangkat (pasca-baca).',
    engineTilawa: 'Tilawa (Offline)',
    engineTilawaDesc: 'Pelacakan kata, hafalan & tajwid langsung di perangkat tanpa server (±42 MB sekali unduh).',
    engineNabr: 'Nabr Live (Pro)',
    engineNabrDesc: 'Pelacakan kata langsung real-time khusus akun Pro.',
    liveModeLabel: 'Cek otomatis tiap 3,2 detik (Gemini)',
    autoKhatamLabel: 'Pop-up setor khatam otomatis saat lulus',
    displaySection: 'Tampilan Bacaan',
    wbw: 'Terjemahan Per Kata',
    latin: 'Transliterasi Latin',
    trans: 'Terjemahan Ayat',
    tajwid: 'Warna Tajwid',
    autoNext: 'Lanjut otomatis',
    themeSection: 'Tema & Tipografi',
    themeAuto: 'Otomatis',
    themeClean: 'Bersih',
    themeSepia: 'Hangat',
    arabicSize: 'Ukuran Arab',
    widthLabel: 'Lebar Bacaan',
    widthCompact: 'Ringkas',
    widthComfort: 'Nyaman',
    widthWide: 'Luas',
    audioSection: 'Audio Qari & Timer',
    repeatLabel: 'Ulang',
    timerOff: 'Timer off',
    toolsSection: 'Alat Cepat',
    tajwidGuide: 'Panduan & Latihan Tajwid',
    resetHighlight: 'Reset sorotan',
    ayahRange: (a, b) => `Ayat ${a}–${b}`,
    ayahSingle: (a) => `Ayat ${a}`,
    tapWordHint: 'Ketuk kata Arab untuk mendengar pelafalan rujukan',
    prevAyah: 'Ayat sebelumnya',
    nextAyah: 'Ayat berikutnya',
    openEnginePanel: 'Buka Panel',
    hide: 'Tutup',
    autoKhatamTitle: 'Bacaan Baik — Setor Khatam?',
    autoKhatamDesc: 'Penilaian bacaan sudah baik. Simpan progres ini ke catatan Khatam harianmu?',
    autoKhatamSave: 'Simpan & Lanjut Ayat',
    autoKhatamLater: 'Nanti Saja',
    autoKhatamSaved: 'Setoran khatam otomatis tersimpan (+15 XP).',
    practiceLogTitle: 'Kata Perlu Latihan',
    practiceLogEmpty: 'Belum ada kata fokus tersimpan dari sesi latihan.',
    clearLog: 'Hapus',
    historyTitle: 'Riwayat Latihan',
    historyEmpty: 'Belum ada sesi latihan tersimpan.',
    sendQueueTitle: 'Kirim ke Guru',
    sendQueueEmpty: 'Gabung kelas di menu Kelas untuk mengirim setoran ke guru.',
    notePlaceholder: 'Catatan untuk guru (opsional)',
    sending: 'Mengirim…',
    sendQueueBtn: 'Kirim Setoran',
    joinFirst: 'Gabung kelas terlebih dahulu di menu Kelas.',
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
    audioOffline: 'Audio rujukan membutuhkan koneksi internet.',
    audioFailed: 'Gagal memutar audio qari.',
  },
  en: {
    navigator: 'Surah List',
    searchPlaceholder: 'Search surah or number…',
    tabSurah: 'Surah',
    tabJuz: 'Juz',
    tabPage: 'Page',
    juzLabel: (n) => `Juz ${n}`,
    mode1: '1 Ayah',
    mode7: 'Full Surah',
    modeMushaf: 'Mushaf',
    viewModeSection: 'Page Layout',
    pageLabel: 'Page',
    prevPage: 'Previous page',
    nextPage: 'Next page',
    mushafLoading: (n) => `Loading page ${n}…`,
    mushafTapHint: 'Tap any Arabic word to hear pronunciation & focus that ayah',
    sourceOnline: 'Online',
    sourceCache: 'Cached',
    sourceOffline: 'Offline',
    tabTahsin: 'Live Reading',
    tabKhatam: 'Khatam',
    historyBtn: 'History',
    historyDrawerTitle: 'Reading History',
    historyTabRecent: 'Recently Read',
    historyTabKhatam: 'Khatam Logs',
    historyTabTahsin: 'Tahsin Practice',
    historyRecentEmpty: 'No reading history recorded yet.',
    startModalTitle: 'Start Tadarus Studio',
    startModalSub: 'Choose where you would like to begin this session.',
    startResumeKhatam: 'Continue from Khatam Log',
    startResumeRecent: 'Continue Last Read',
    startResumeHintEmpty: 'No Khatam logs yet — start from the beginning.',
    startFreshTitle: 'Start Fresh',
    startFreshDesc: 'Begin at Al-Fatihah : 1 (Page 1).',
    startChooseOther: 'Pick another surah or page',
    startRandomTitle: 'Random',
    startRandomDesc: 'Jump to a random page or ayah for spontaneous practice.',
    startQuickBtn: 'Start Menu',
    popupPageBtn: 'Page Fullscreen',
    popupAyahBtn: 'Ayah Fullscreen',
    popupPageTitle: 'Fullscreen Page View',
    popupAyahTitle: 'Fullscreen Ayah View',
    settings: 'Settings',
    pinPanel: 'Pin',
    unpinPanel: 'Auto-hide',
    close: 'Close',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit fullscreen',
    engineSection: 'AI Tahsin Engine',
    proLockedNote: 'Pro/Admin active · Freely switch between Nabr Live, TajweedFormer, Tilawa (Offline), and AI Coach (Gemini).',
    engineGemini: 'AI Coach (Gemini)',
    engineGeminiDesc: 'Flexible audio coaching & calm tips (free default).',
    engineTf: 'TajweedFormer',
    engineTfDesc: 'On-device Quran Lab acoustic engine (post-take).',
    engineTilawa: 'Tilawa (Offline)',
    engineTilawaDesc: 'On-device word tracking, memorization & tajweed with no server (~42 MB once).',
    engineNabr: 'Nabr Live (Pro)',
    engineNabrDesc: 'Real-time word tracking exclusively for Pro accounts.',
    liveModeLabel: 'Auto-check every 3.2s (Gemini)',
    autoKhatamLabel: 'Auto-prompt Khatam log on passing take',
    displaySection: 'Reading Display',
    wbw: 'Word-by-word Translation',
    latin: 'Latin Transliteration',
    trans: 'Ayah Translation',
    tajwid: 'Tajwid Colors',
    autoNext: 'Auto-play next',
    themeSection: 'Theme & Typography',
    themeAuto: 'Auto',
    themeClean: 'Clean',
    themeSepia: 'Warm',
    arabicSize: 'Arabic Size',
    widthLabel: 'Reading Width',
    widthCompact: 'Compact',
    widthComfort: 'Comfort',
    widthWide: 'Wide',
    audioSection: 'Qari Audio & Timer',
    repeatLabel: 'Repeat',
    timerOff: 'Timer off',
    toolsSection: 'Quick Tools',
    tajwidGuide: 'Tajwid Guide & Drill',
    resetHighlight: 'Reset highlights',
    ayahRange: (a, b) => `Ayah ${a}–${b}`,
    ayahSingle: (a) => `Ayah ${a}`,
    tapWordHint: 'Tap any Arabic word to hear reference pronunciation',
    prevAyah: 'Previous ayah',
    nextAyah: 'Next ayah',
    openEnginePanel: 'Open Panel',
    hide: 'Hide',
    autoKhatamTitle: 'Great Recitation — Log Khatam?',
    autoKhatamDesc: 'Your recitation passed review. Save this progress to your daily Khatam log?',
    autoKhatamSave: 'Save & Next Ayah',
    autoKhatamLater: 'Maybe Later',
    autoKhatamSaved: 'Khatam log saved automatically (+15 XP).',
    practiceLogTitle: 'Focus Practice Words',
    practiceLogEmpty: 'No focus words saved yet.',
    clearLog: 'Clear',
    historyTitle: 'Session History',
    historyEmpty: 'No recitation sessions saved yet.',
    sendQueueTitle: 'Send to Teacher',
    sendQueueEmpty: 'Join a class in the Class menu to send recitation metadata.',
    notePlaceholder: 'Optional note for teacher',
    sending: 'Sending…',
    sendQueueBtn: 'Submit',
    joinFirst: 'Please join a class first in the Class menu.',
    khatamTitle: '30-Juz Khatam Plan',
    khatamActive: (days, daily) => `Target ${days} days · ±${daily} pages/day`,
    khatamEmpty: 'Set a khatam target in days to track your pace.',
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
    audioOffline: 'Reference audio requires an internet connection.',
    audioFailed: 'Could not play Qari audio.',
  },
  ar: {
    navigator: 'قائمة السور',
    searchPlaceholder: 'ابحث عن سورة أو رقم…',
    tabSurah: 'السور',
    tabJuz: 'الأجزاء',
    tabPage: 'صفحة',
    juzLabel: (n) => `الجزء ${n}`,
    mode1: 'آية واحدة',
    mode7: 'السورة كاملة',
    modeMushaf: 'مصحف',
    viewModeSection: 'عرض الصفحة',
    pageLabel: 'ص',
    prevPage: 'الصفحة السابقة',
    nextPage: 'الصفحة التالية',
    mushafLoading: (n) => `جارٍ تحميل صفحة ${n}…`,
    mushafTapHint: 'انقر على أي كلمة لسماع النطق وتحديد الآية',
    sourceOnline: 'متصل',
    sourceCache: 'محفوظ',
    sourceOffline: 'بلا اتصال',
    tabTahsin: 'تلاوة مباشرة',
    tabKhatam: 'الختمة',
    historyBtn: 'السجل',
    historyDrawerTitle: 'سجل القراءة',
    historyTabRecent: 'آخر القراءات',
    historyTabKhatam: 'سجل الختمة',
    historyTabTahsin: 'تدريب التحسين',
    historyRecentEmpty: 'لا يوجد سجل قراءة بعد.',
    startModalTitle: 'ابدأ جلسة التدارس',
    startModalSub: 'اختر موضع البدء لجلستك اليوم.',
    startResumeKhatam: 'المتابعة من سجل الختمة',
    startResumeRecent: 'المتابعة من آخر قراءة',
    startResumeHintEmpty: 'لا توجد سجلات ختمة بعد — ابدأ من الفاتحة.',
    startFreshTitle: 'بداية جديدة',
    startFreshDesc: 'البدء من سورة الفاتحة: ١ (صفحة ١).',
    startChooseOther: 'اختر سورة أو صفحة أخرى',
    startRandomTitle: 'عشوائي',
    startRandomDesc: 'الانتقال إلى صفحة أو آية عشوائية للتدريب.',
    startQuickBtn: 'قائمة البدء',
    popupPageBtn: 'عرض الصفحة كاملاً',
    popupAyahBtn: 'عرض الآية كاملاً',
    popupPageTitle: 'عرض الصفحة بملء الشاشة',
    popupAyahTitle: 'عرض الآية بملء الشاشة',
    settings: 'الإعدادات',
    pinPanel: 'تثبيت',
    unpinPanel: 'إخفاء تلقائي',
    close: 'إغلاق',
    fullscreen: 'ملء الشاشة',
    exitFullscreen: 'إنهاء ملء الشاشة',
    engineSection: 'محرك التحسين الذكي',
    proLockedNote: 'حساب Pro/Admin مفعّل · يمكنك التبديل بحرية بين Nabr وTajweedFormer وTilawa ومدرب AI (Gemini).',
    engineGemini: 'مدرب AI (Gemini)',
    engineGeminiDesc: 'تحليل صوتي مرن ونصائح تدريب هادئة (الافتراضي المجاني).',
    engineTf: 'TajweedFormer',
    engineTfDesc: 'محرك Quran Lab الصوتي المحلي على الجهاز.',
    engineTilawa: 'Tilawa (دون إنترنت)',
    engineTilawaDesc: 'تتبع الكلمات والحفظ والتجويد على الجهاز دون خادم (~42 ميجابايت مرة واحدة).',
    engineNabr: 'Nabr مباشر (Pro)',
    engineNabrDesc: 'تتبع مباشر للكلمات حصرياً لحسابات Pro.',
    liveModeLabel: 'فحص تلقائي كل ٣.٢ ثوانٍ (Gemini)',
    autoKhatamLabel: 'عرض تسجيل الختمة تلقائياً عند الإتقان',
    displaySection: 'عرض القراءة',
    wbw: 'ترجمة كلمة بكلمة',
    latin: 'النطق اللاتيني',
    trans: 'ترجمة الآية',
    tajwid: 'ألوان التجويد',
    autoNext: 'تشغيل متواصل',
    themeSection: 'المظهر والخط',
    themeAuto: 'تلقائي',
    themeClean: 'نقي',
    themeSepia: 'دافئ',
    arabicSize: 'حجم الخط',
    widthLabel: 'عرض الصفحة',
    widthCompact: 'مضغوط',
    widthComfort: 'مريح',
    widthWide: 'واسع',
    audioSection: 'القارئ والمؤقت',
    repeatLabel: 'تكرار',
    timerOff: 'بلا مؤقت',
    toolsSection: 'أدوات سريعة',
    tajwidGuide: 'دليل وتدريب التجويد',
    resetHighlight: 'مسح التظليل',
    ayahRange: (a, b) => `الآيات ${a}–${b}`,
    ayahSingle: (a) => `الآية ${a}`,
    tapWordHint: 'انقر على أي كلمة لسماع النطق المرجعي',
    prevAyah: 'الآية السابقة',
    nextAyah: 'الآية التالية',
    openEnginePanel: 'فتح اللوحة',
    hide: 'إخفاء',
    autoKhatamTitle: 'تلاوة متقنة — تسجيل في الختمة؟',
    autoKhatamDesc: 'تلاوتك جيدة وموفقة. هل ترغب في حفظها ضمن سجل الختمة اليومي؟',
    autoKhatamSave: 'حفظ والانتقال للتالية',
    autoKhatamLater: 'لاحقاً',
    autoKhatamSaved: 'تم حفظ سجل الختمة تلقائياً (+١٥ XP).',
    practiceLogTitle: 'كلمات المراجعة',
    practiceLogEmpty: 'لا توجد كلمات مراجعة محفوظة بعد.',
    clearLog: 'مسح',
    historyTitle: 'سجل الجلسات',
    historyEmpty: 'لا توجد جلسات محفوظة بعد.',
    sendQueueTitle: 'إرسال للمعلم',
    sendQueueEmpty: 'انضم لفصل من قائمة الفصول لإرسال بيانات التلاوة.',
    notePlaceholder: 'ملاحظة للمعلم (اختياري)',
    sending: 'جارٍ الإرسال…',
    sendQueueBtn: 'إرسال',
    joinFirst: 'انضم إلى فصل أولاً من قائمة الفصول.',
    khatamTitle: 'خطة ختمة ٣٠ جزءاً',
    khatamActive: (days, daily) => `الهدف ${days} يوماً · ±${daily} صفحة يومياً`,
    khatamEmpty: 'حدد عدد الأيام لمتابعة الختمة.',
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
    audioOffline: 'يتطلب الصوت المرجعي اتصالاً بالإنترنت.',
    audioFailed: 'تعذر تشغيل تلاوة القارئ.',
  },
};

const SIZE_ORDER: ArabicFontSize[] = ['sm', 'md', 'lg', 'xl'];

export const TadarusView: React.FC = () => {
  const {
    language,
    isPro,
    adminProAccess,
    khatamPlan,
    saveKhatamPlan,
    tadarusLogs,
    addTadarusLog,
    tahsinLogs,
    addTahsinLog,
    myClasses,
    joinedClasses,
    submitRecitationForReview,
    bookmarks,
    toggleBookmark,
    lastReadSurah,
    lastReadAyah,
    saveLastRead,
    addXp,
    showToast,
  } = useApp();

  const c = COPY[language];
  const { prefs, updatePref } = useReaderPrefs();

  const [tab, setTab] = useState<'tahsin' | 'khatam'>('tahsin');
  const [studioMode, setStudioMode] = useState<StudioMode>(() => loadStudioModePref());

  // Entry Quick Start / Resume popup (shown each time user enters Tadarus Studio)
  const [startModalOpen, setStartModalOpen] = useState(true);
  const [hasChosenStart, setHasChosenStart] = useState(false);

  // Reading History drawer & local history list
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState<'recent' | 'khatam' | 'tahsin'>('recent');
  const [readingHistory, setReadingHistory] = useState<ReadingHistoryItem[]>(() => loadReadingHistory());

  // Fullscreen Pop-up for Page OR Ayah
  const [fullscreenPopup, setFullscreenPopup] = useState<'page' | 'ayah' | null>(null);

  // 604-page Madinah Mushaf mode state
  const [mushafPage, setMushafPage] = useState(1);
  const [mushafPageInput, setMushafPageInput] = useState('1');
  const [mushafAyahs, setMushafAyahs] = useState<MushafPageAyah[]>([]);
  const [mushafLoading, setMushafLoading] = useState(false);
  const [mushafSource, setMushafSource] = useState<'offline' | 'cache' | 'online'>('offline');
  const [mushafFocusRef, setMushafFocusRef] = useState<{ surahNumber: number; ayahNumber: number } | null>(null);
  const lastMushafSyncedSurahRef = useRef<number>(1);

  // Engine choice: Pro/Admin default to Nabr Live when unset, and can switch freely among all 4 engines.
  const [userEnginePref, setUserEnginePref] = useState<TahsinEngineChoice | null>(() => loadEnginePref());
  const activeEngine: TahsinEngineChoice = isPro
    ? (userEnginePref ?? 'nabr')
    : userEnginePref === 'quranlab' || userEnginePref === 'tilawa'
      ? userEnginePref
      : 'gemini';
  const [geminiLiveMode, setGeminiLiveMode] = useState(true);
  const [autoKhatamPrompt, setAutoKhatamPrompt] = useState<boolean>(() => loadAutoKhatamPref());
  const [classicSheetOpen, setClassicSheetOpen] = useState(false);
  const nabrPanelRef = useRef<NabrTahsinPanelHandle | null>(null);
  const tajweedPanelRef = useRef<TajweedFormerPanelHandle | null>(null);
  const tilawaPanelRef = useRef<TilawaTahsinPanelHandle | null>(null);
  const [nabrLiveStatus, setNabrLiveStatus] = useState<'idle' | 'connecting' | 'listening' | 'reconnecting'>('idle');
  const [tajweedLiveStatus, setTajweedLiveStatus] = useState<'idle' | 'loading' | 'listening' | 'finishing'>('idle');
  const [tilawaLiveStatus, setTilawaLiveStatus] = useState<'idle' | 'loading' | 'listening' | 'finishing'>('idle');
  const lastEngineErrorRef = useRef<string | null>(null);
  const nabrOrchestratorRef = useRef<TahsinFeedbackOrchestrator | null>(null);
  const nabrPauseTimerRef = useRef<number | null>(null);
  const nabrLatestStateRef = useRef<NabrWordHighlightState | null>(null);
  const nabrPrevStatusRef = useRef<'idle' | 'connecting' | 'listening' | 'reconnecting'>('idle');
  const [nabrTutorSnap, setNabrTutorSnap] = useState<OrchestratorSnapshot | null>(null);
  const [nabrTutorVoice, setNabrTutorVoice] = useState(true);
  const [nabrTutorDismissedId, setNabrTutorDismissedId] = useState<string | null>(null);
  const [nabrQuestionDraft, setNabrQuestionDraft] = useState('');
  const [tajweedTutorSnap, setTajweedTutorSnap] = useState<OrchestratorSnapshot | null>(null);
  const [tajweedTutorDismissedId, setTajweedTutorDismissedId] = useState<string | null>(null);
  const [tilawaTutorSnap, setTilawaTutorSnap] = useState<OrchestratorSnapshot | null>(null);
  const [tilawaTutorDismissedId, setTilawaTutorDismissedId] = useState<string | null>(null);
  const [tajweedLivePreview, setTajweedLivePreview] = useState<{ settled: string; tentative: string } | null>(null);
  const [geminiReviewBanner, setGeminiReviewBanner] = useState<{
    id: string;
    badgeText: string;
    tone: 'kuat' | 'baik' | 'perlu_latihan';
    summary: string;
    practiceTip?: string;
    surahNumber: number;
    ayahNumber: number;
  } | null>(null);

  // Real-time Auto-Follow Highlight Marks & Auto-Scroll
  const [isLiveReciting, setIsLiveReciting] = useState(false);
  const [autoScrollFollow, setAutoScrollFollow] = useState(true);
  const [activeFollowKey, setActiveFollowKey] = useState<string | null>(null);
  const [followedKeys, setFollowedKeys] = useState<Set<string>>(() => new Set());
  const wordElRefs = useRef<Record<string, HTMLElement | null>>({});
  const fsWordElRefs = useRef<Record<string, HTMLElement | null>>({});
  const fullscreenScrollRef = useRef<HTMLDivElement | null>(null);
  const followCursorRef = useRef<number>(-1);
  const lastScrolledKeyRef = useRef<string | null>(null);
  const followedKeysRef = useRef<Set<string>>(new Set());

  // Tafhim-matching Layout & Side Panels
  const [navOpen, setNavOpen] = useState(false);
  const [navTab, setNavTab] = useState<'surah' | 'juz' | 'page'>('surah');
  const [searchQuery, setSearchQuery] = useState('');
  const [configOpen, setConfigOpen] = useState(false);
  const [configPinned, setConfigPinned] = useState(false);
  const [paperTheme, setPaperTheme] = useState<PaperTheme>('auto');
  const [measureWidth, setMeasureWidth] = useState<MeasureWidth>('comfortable');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const configHideTimerRef = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [selectedSurah, setSelectedSurah] = useState(1);
  const [pendingJumpAyah, setPendingJumpAyah] = useState<number | null>(null);
  const [ayahs, setAyahs] = useState<AyahData[]>([]);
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
  const [tilawaState, setTilawaState] = useState<TilawaWordHighlightState | null>(null);

  // Gemini AI Coach word focus hints + Mistake Log (locked to the exact assessed ayah)
  const [geminiFocusMap, setGeminiFocusMap] = useState<Record<string, string>>({});
  const [geminiFocusRef, setGeminiFocusRef] = useState<{ surahNumber: number; ayahNumber: number } | null>(null);
  const [mistakeLog, setMistakeLog] = useState<PracticeMistakeItem[]>(() => loadMistakeLog());

  // Unified End-of-Session Resume + Setor Khatam Modal state
  const [resumeData, setResumeData] = useState<SessionResumeData | null>(null);
  const [khatamModalNote, setKhatamModalNote] = useState('');
  const [khatamModalSaving, setKhatamModalSaving] = useState(false);
  const nabrPromptedKeyRef = useRef<string>('');
  const loggedNabrMistakeKeysRef = useRef<Set<string>>(new Set());
  const loggedTilawaMistakeKeysRef = useRef<Set<string>>(new Set());
  const pendingLoopRef = useRef<{ surahNumber: number; ayahNumber: number; loops: 1 | 3 | 5 | 10 } | null>(null);
  const followAyahRef = useRef<{ surahNumber: number; ayahNumber: number } | null>(null);
  const followWordCursorRef = useRef<number>(-1);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const pendingAutoPlaySurahRef = useRef<{ surahNumber: number; slow: boolean; qari?: QariId } | null>(null);
  const pendingAutoPlayPageRef = useRef<{ page: number; slow: boolean; qari?: QariId } | null>(null);
  const mushafAyahsRef = useRef<MushafPageAyah[]>([]);
  const mushafPageRef = useRef<number>(mushafPage);
  const playAyahSequenceRef = useRef<((ayahNum: number, slow: boolean, overrideQari?: QariId) => void) | null>(null);
  const playMushafSequenceRef = useRef<((surahNum: number, ayahNum: number, slow: boolean, overrideQari?: QariId) => void) | null>(null);
  const scheduleAutoAdvanceOnPassRef = useRef<((fromSurah: number, fromAyah: number, delayMs?: number) => void) | null>(null);
  const nabrActiveRef = useRef(false);
  const tilawaActiveRef = useRef(false);
  const tilawaAutoJumpRef = useRef<number | null>(null);
  const tilawaPrevStatusRef = useRef<'idle' | 'loading' | 'listening' | 'finishing'>('idle');
  const tajweedPrevListeningRef = useRef(false);
  const activeEngineRef = useRef(activeEngine);

  const [lastDurationSec, setLastDurationSec] = useState(0);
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

  // Khatam tab form state
  const [logSurah, setLogSurah] = useState(1);
  const [fromAyah, setFromAyah] = useState(1);
  const [toAyah, setToAyah] = useState(7);
  const [pagesRead, setPagesRead] = useState(2);
  const [logNote, setLogNote] = useState('');
  const [targetDaysInput, setTargetDaysInput] = useState(30);

  const qariAudioRef = useRef<HTMLAudioElement | null>(null);
  const autoPlayActiveRef = useRef(false);
  const ayahsRef = useRef<AyahData[]>([]);
  const prefsRef = useRef(prefs);
  const surahRef = useRef(selectedSurah);
  const repeatCountRef = useRef<1 | 3 | 5 | 10 | 'inf'>(1);
  const loopStartRef = useRef(1);
  const loopEndRef = useRef(1);
  const loopIterRef = useRef(0);
  const swipeStartXRef = useRef<number | null>(null);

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
    mushafAyahsRef.current = mushafAyahs;
  }, [mushafAyahs]);
  useEffect(() => {
    mushafPageRef.current = mushafPage;
  }, [mushafPage]);
  useEffect(() => {
    activeEngineRef.current = activeEngine;
  }, [activeEngine]);
  useEffect(() => {
    nabrActiveRef.current = Boolean(nabrState && !nabrState.surahFinished);
  }, [nabrState]);
  useEffect(() => {
    tilawaActiveRef.current = tilawaLiveStatus === 'listening' || tilawaLiveStatus === 'loading';
  }, [tilawaLiveStatus]);

  // Pro Mode: initialize the unified AI Coach · Gemini orchestrator that consumes
  // authoritative Nabr Live backend assessments (never re-judging audio).
  useEffect(() => {
    const orch = new TahsinFeedbackOrchestrator({
      mode: 'interactive',
      language,
      surahNumber: selectedSurah,
      surahName: SURAHS.find((s) => s.number === selectedSurah)?.name ?? `Surah ${selectedSurah}`,
      ayahNumber: selectedAyahNum,
      voiceEnabled: nabrTutorVoice,
      dedupeCooldownMs: 12000,
      onStateChange: (snap) => setNabrTutorSnap(snap),
    });
    nabrOrchestratorRef.current = orch;
    setNabrTutorSnap(orch.getSnapshot());
    return () => {
      if (nabrPauseTimerRef.current !== null) {
        window.clearTimeout(nabrPauseTimerRef.current);
        nabrPauseTimerRef.current = null;
      }
      orch.destroy();
      nabrOrchestratorRef.current = null;
    };
    // Initialize once on mount; language, voice, and location sync in effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    nabrOrchestratorRef.current?.setLanguage(language);
  }, [language]);

  useEffect(() => {
    nabrOrchestratorRef.current?.setVoiceEnabled(nabrTutorVoice);
  }, [nabrTutorVoice]);

  useEffect(() => {
    const sMeta = SURAHS.find((s) => s.number === selectedSurah);
    nabrOrchestratorRef.current?.setContext(selectedSurah, selectedAyahNum, sMeta?.name);
  }, [selectedSurah, selectedAyahNum]);
  useEffect(() => {
    if (!targetClassId && submitClassOptions.length > 0) {
      setTargetClassId(submitClassOptions[0].classId);
    }
  }, [submitClassOptions, targetClassId]);

  const selectStudioMode = useCallback((next: StudioMode) => {
    setStudioMode(next);
    try {
      localStorage.setItem(STUDIO_MODE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    if (next === 'mushaf' && lastMushafSyncedSurahRef.current !== selectedSurah) {
      const meta = SURAHS.find((s) => s.number === selectedSurah);
      if (meta?.startPage) {
        setMushafPage(meta.startPage);
        setMushafPageInput(String(meta.startPage));
        lastMushafSyncedSurahRef.current = selectedSurah;
      }
    }
  }, [selectedSurah]);

  const selectEngine = (next: TahsinEngineChoice) => {
    if (next === 'nabr' && !isPro) return;
    if (next === activeEngine) {
      setConfigOpen(false);
      return;
    }
    nabrPanelRef.current?.stop();
    tajweedPanelRef.current?.stop();
    tilawaPanelRef.current?.stop();
    if (nabrPauseTimerRef.current !== null) {
      window.clearTimeout(nabrPauseTimerRef.current);
      nabrPauseTimerRef.current = null;
    }
    nabrLatestStateRef.current = null;
    nabrOrchestratorRef.current?.cancel();
    setNabrTutorDismissedId(null);
    setTajweedTutorDismissedId(null);
    setTilawaTutorDismissedId(null);
    setTajweedLivePreview(null);
    setGeminiReviewBanner(null);
    clearHighlights();
    setClassicSheetOpen(false);
    setUserEnginePref(next);
    try {
      localStorage.setItem(ENGINE_PREF_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const toggleAutoKhatamPrompt = (val: boolean) => {
    setAutoKhatamPrompt(val);
    try {
      localStorage.setItem(AUTO_KHATAM_STORAGE_KEY, String(val));
    } catch {
      // ignore
    }
  };

  // Auto-hide hover handlers matching TafhimView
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

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      try {
        if (next && rootRef.current?.requestFullscreen && !document.fullscreenElement) {
          rootRef.current.requestFullscreen().catch(() => {});
        } else if (!next && document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      } catch {
        // CSS fixed overlay handles fullscreen fallback cleanly
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const stopQariPlayback = useCallback(() => {
    autoPlayActiveRef.current = false;
    pendingAutoPlaySurahRef.current = null;
    pendingAutoPlayPageRef.current = null;
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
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
    const resumeAutoPlay =
      pendingAutoPlaySurahRef.current?.surahNumber === selectedSurah
        ? pendingAutoPlaySurahRef.current
        : null;
    if (!resumeAutoPlay) {
      stopQariPlayback();
    }
    const isTilawaFreeJump = tilawaAutoJumpRef.current === selectedSurah;
    if (isTilawaFreeJump) {
      tilawaAutoJumpRef.current = null;
    } else {
      tilawaPanelRef.current?.stop();
    }
    fetchSurahAyahs(selectedSurah).then((res) => {
      if (!active) return;
      setAyahs(res.ayahs);
      ayahsRef.current = res.ayahs;
      const targetNum =
        pendingJumpAyah && res.ayahs.some((a) => a.number === pendingJumpAyah)
          ? pendingJumpAyah
          : res.ayahs[0]?.number ?? 1;
      setPendingJumpAyah(null);
      setSelectedAyahNum(targetNum);
      setLoopStart(targetNum);
      setLoopEnd(targetNum);
      setLoopIter(0);
      loopIterRef.current = 0;
      setEngineResult(null);
      setEngineRef(null);
      setNabrState(null);
      if (!isTilawaFreeJump) {
        setTilawaState(null);
      }
      setGeminiFocusMap({});
      setGeminiFocusRef(null);
      followAyahRef.current = { surahNumber: selectedSurah, ayahNumber: targetNum };
      followWordCursorRef.current = -1;
      followCursorRef.current = -1;
      lastScrolledKeyRef.current = null;
      setActiveFollowKey(null);
      const empty = new Set<string>();
      followedKeysRef.current = empty;
      setFollowedKeys(empty);
      setSubmitMsg(null);
      if (resumeAutoPlay) {
        pendingAutoPlaySurahRef.current = null;
        autoPlayActiveRef.current = true;
        window.requestAnimationFrame(() => {
          playAyahSequenceRef.current?.(targetNum, resumeAutoPlay.slow, resumeAutoPlay.qari);
        });
      }
    });
    return () => {
      active = false;
    };
  }, [selectedSurah, stopQariPlayback]);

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
      cancelConfigHide();
      stopQariPlayback();
    };
  }, [stopQariPlayback]);

  useEffect(() => {
    if (studioMode !== 'mushaf') return;
    let active = true;
    const resumePagePlay =
      pendingAutoPlayPageRef.current?.page === mushafPage ? pendingAutoPlayPageRef.current : null;
    setMushafLoading(true);
    setMushafPageInput(String(mushafPage));
    fetchMushafPage(mushafPage)
      .then((res) => {
        if (!active) return;
        setMushafAyahs(res.ayahs);
        mushafAyahsRef.current = res.ayahs;
        setMushafSource(res.source);
        const first = res.ayahs[0];
        if (first) {
          setMushafFocusRef({ surahNumber: first.surahNumber, ayahNumber: first.number });
          followAyahRef.current = { surahNumber: first.surahNumber, ayahNumber: first.number };
          lastMushafSyncedSurahRef.current = first.surahNumber;
        }
        setEngineResult(null);
        setEngineRef(null);
        // Preserve active Nabr / Tilawa highlights when flowing continuously across Mushaf pages.
        if (!(activeEngineRef.current === 'nabr' && nabrActiveRef.current)) {
          setNabrState(null);
        }
        if (!(activeEngineRef.current === 'tilawa' && tilawaActiveRef.current)) {
          setTilawaState(null);
        }
        setGeminiFocusMap({});
        setGeminiFocusRef(null);
        followWordCursorRef.current = -1;
        followCursorRef.current = -1;
        lastScrolledKeyRef.current = null;
        setActiveFollowKey(null);
        const empty = new Set<string>();
        followedKeysRef.current = empty;
        setFollowedKeys(empty);
        nabrPromptedKeyRef.current = '';
        if (resumePagePlay && first) {
          pendingAutoPlayPageRef.current = null;
          autoPlayActiveRef.current = true;
          window.requestAnimationFrame(() => {
            playMushafSequenceRef.current?.(first.surahNumber, first.number, resumePagePlay.slow, resumePagePlay.qari);
          });
        }
      })
      .finally(() => {
        if (active) setMushafLoading(false);
      });
    return () => {
      active = false;
    };
  }, [studioMode, mushafPage]);

  const visibleAyahs = useMemo(() => {
    if (ayahs.length === 0) return [];
    const startIdx = Math.max(0, ayahs.findIndex((a) => a.number === selectedAyahNum));
    return studioMode === 'live'
      ? ayahs
      : ayahs.slice(startIdx, startIdx + 1);
  }, [ayahs, selectedAyahNum, studioMode]);

  const surahMeta = SURAHS.find((s) => s.number === selectedSurah) ?? SURAHS[0];
  const currentAyah = ayahs.find((a) => a.number === selectedAyahNum) ?? ayahs[0];

  const mushafFocusAyah = useMemo(() => {
    if (mushafAyahs.length === 0) return undefined;
    if (mushafFocusRef) {
      const found = mushafAyahs.find(
        (a) => a.surahNumber === mushafFocusRef.surahNumber && a.number === mushafFocusRef.ayahNumber
      );
      if (found) return found;
    }
    return mushafAyahs[0];
  }, [mushafAyahs, mushafFocusRef]);

  const mushafPageSurahs = useMemo(() => {
    const seen = new Set<number>();
    const list: { number: number; name: string; arabicName: string }[] = [];
    for (const a of mushafAyahs) {
      if (!seen.has(a.surahNumber)) {
        seen.add(a.surahNumber);
        list.push({
          number: a.surahNumber,
          name: a.surahName,
          arabicName: a.surahArabicName,
        });
      }
    }
    return list;
  }, [mushafAyahs]);

  const mushafCurrentJuz = useMemo(() => {
    if (mushafAyahs[0]?.juz) return mushafAyahs[0].juz;
    let j = 1;
    for (let i = 0; i < JUZ_START_PAGES.length; i++) {
      if (mushafPage >= JUZ_START_PAGES[i]) j = i + 1;
    }
    return j;
  }, [mushafAyahs, mushafPage]);

  const mushafFullPageText = useMemo(() => {
    if (mushafAyahs.length === 0) return '';
    return mushafAyahs
      .map((a) => stripLeadingBismillah(a.arabic, a.surahNumber, a.number))
      .join(' ')
      .slice(0, 1950);
  }, [mushafAyahs]);

  const flatVisibleWords = useMemo(() => {
    const out: {
      key: string;
      surahNumber: number;
      ayahNumber: number;
      wordIndex: number;
      norm: string;
      raw: string;
    }[] = [];
    if (studioMode === 'mushaf') {
      for (const a of mushafAyahs) {
        const cleanArabic = stripLeadingBismillah(a.arabic, a.surahNumber, a.number);
        const tokens = cleanArabic.split(/\s+/).filter(Boolean);
        tokens.forEach((tok, idx) => {
          if (isStandaloneWaqfToken(tok)) return;
          const { base } = splitWordAndWaqf(tok);
          if (!base) return;
          out.push({
            key: `${a.surahNumber}:${a.number}:${idx}`,
            surahNumber: a.surahNumber,
            ayahNumber: a.number,
            wordIndex: idx,
            norm: normalizeArabicMatch(base),
            raw: base,
          });
        });
      }
      return out;
    }
    for (const ayah of visibleAyahs) {
      const tokens = ayah.arabic.split(/\s+/).filter(Boolean);
      tokens.forEach((tok, idx) => {
        if (isStandaloneWaqfToken(tok)) return;
        const { base } = splitWordAndWaqf(tok);
        if (!base) return;
        out.push({
          key: `${selectedSurah}:${ayah.number}:${idx}`,
          surahNumber: selectedSurah,
          ayahNumber: ayah.number,
          wordIndex: idx,
          norm: normalizeArabicMatch(base),
          raw: base,
        });
      });
    }
    return out;
  }, [mushafAyahs, selectedSurah, studioMode, visibleAyahs]);

  const scrollToWordKey = useCallback(
    (key: string | null, force = false) => {
      if (!key || !autoScrollFollow) return;
      if (!force && lastScrolledKeyRef.current === key) return;

      if (fullscreenPopup) {
        const container = fullscreenScrollRef.current;
        const el = fsWordElRefs.current[key];
        if (container && el) {
          lastScrolledKeyRef.current = key;
          const containerRect = container.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const targetTop =
            container.scrollTop +
            (elRect.top - containerRect.top) -
            container.clientHeight * 0.4 +
            elRect.height / 2;
          container.scrollTo({
            top: Math.max(0, targetTop),
            behavior: 'smooth',
          });
          return;
        }
      }

      const el = wordElRefs.current[key];
      if (el && typeof el.scrollIntoView === 'function') {
        lastScrolledKeyRef.current = key;
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
    },
    [autoScrollFollow, fullscreenPopup]
  );

  // When opening fullscreen pop-up, immediately scroll to the currently followed word inside it
  useEffect(() => {
    if (!fullscreenPopup || !activeFollowKey || !autoScrollFollow) return;
    const raf = window.requestAnimationFrame(() => {
      scrollToWordKey(activeFollowKey, true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [fullscreenPopup, activeFollowKey, autoScrollFollow, scrollToWordKey]);

  const resetAutoFollow = useCallback(() => {
    followCursorRef.current = -1;
    followWordCursorRef.current = -1;
    followAyahRef.current = null;
    lastScrolledKeyRef.current = null;
    setActiveFollowKey(null);
    const empty = new Set<string>();
    followedKeysRef.current = empty;
    setFollowedKeys(empty);
  }, []);

  const handleLiveFollow = useCallback(
    (heardText: string, source: 'speech' | 'gemini' = 'speech') => {
      if (flatVisibleWords.length === 0) return;
      const tokens = heardText
        .split(/\s+/)
        .map((t) => normalizeArabicMatch(t))
        .filter((t) => t.length >= 2);
      if (tokens.length === 0) return;

      // Determine the single active ayah so highlights NEVER jump to another ayah
      // even when words sound identical.
      let target: { surahNumber: number; ayahNumber: number } | null = null;
      if (studioMode === 'focus') {
        target = { surahNumber: selectedSurah, ayahNumber: selectedAyahNum };
      } else if (studioMode === 'mushaf') {
        const cur = followAyahRef.current;
        if (cur && mushafAyahs.some((a) => a.surahNumber === cur.surahNumber && a.number === cur.ayahNumber)) {
          target = cur;
        } else if (
          mushafFocusRef &&
          mushafAyahs.some((a) => a.surahNumber === mushafFocusRef.surahNumber && a.number === mushafFocusRef.ayahNumber)
        ) {
          target = mushafFocusRef;
        } else if (mushafAyahs[0]) {
          target = { surahNumber: mushafAyahs[0].surahNumber, ayahNumber: mushafAyahs[0].number };
        }
      } else {
        const cur = followAyahRef.current;
        if (cur && cur.surahNumber === selectedSurah && ayahs.some((a) => a.number === cur.ayahNumber)) {
          target = cur;
        } else {
          target = { surahNumber: selectedSurah, ayahNumber: selectedAyahNum };
        }
      }
      if (!target) return;

      if (
        !followAyahRef.current ||
        followAyahRef.current.surahNumber !== target.surahNumber ||
        followAyahRef.current.ayahNumber !== target.ayahNumber
      ) {
        followAyahRef.current = target;
        followWordCursorRef.current = -1;
      }

      const ayahWords = flatVisibleWords.filter(
        (w) => w.surahNumber === target!.surahNumber && w.ayahNumber === target!.ayahNumber
      );
      if (ayahWords.length === 0) return;

      let cursor = followWordCursorRef.current;
      const nextFollowed = new Set(followedKeysRef.current);
      const isGemini = source === 'gemini';
      const scanTokens = (toks: string[], span: number) => {
        let advanced = false;
        for (const spk of toks) {
          const isFirstLock = cursor < 0;
          const searchStart = isFirstLock ? 0 : cursor + 1;
          if (searchStart >= ayahWords.length) break;
          const searchEnd = isFirstLock
            ? Math.min(ayahWords.length, 6)
            : Math.min(ayahWords.length, searchStart + span);
          for (let i = searchStart; i < searchEnd; i++) {
            const targetNorm = ayahWords[i].norm;
            if (!isArabicTokenMatch(targetNorm, spk)) continue;
            const fillStart = cursor >= 0 ? cursor : 0;
            for (let j = fillStart; j <= i; j++) {
              nextFollowed.add(ayahWords[j].key);
            }
            cursor = i;
            advanced = true;
            break;
          }
        }
        return advanced;
      };

      if (isGemini) {
        scanTokens(tokens.slice(-12), 8);
      } else if (cursor < 0) {
        scanTokens(tokens.slice(-4), 5);
      } else {
        const hit = scanTokens(tokens.slice(-3), 4);
        if (!hit) {
          scanTokens(tokens.slice(-5), 6);
        }
      }

      if (cursor >= 0 && cursor < ayahWords.length) {
        const matched = ayahWords[cursor];
        followWordCursorRef.current = cursor;
        followCursorRef.current = cursor;
        followedKeysRef.current = nextFollowed;
        setFollowedKeys(nextFollowed);
        setActiveFollowKey(matched.key);
        if (studioMode === 'mushaf') {
          setMushafFocusRef((prev) =>
            prev?.surahNumber === matched.surahNumber && prev?.ayahNumber === matched.ayahNumber
              ? prev
              : { surahNumber: matched.surahNumber, ayahNumber: matched.ayahNumber }
          );
        }
        scrollToWordKey(matched.key);

        // Only advance sequentially AFTER reaching the final word of this ayah.
        if (cursor >= ayahWords.length - 1 && studioMode !== 'focus') {
          if (studioMode === 'mushaf') {
            const idx = mushafAyahs.findIndex(
              (a) => a.surahNumber === target!.surahNumber && a.number === target!.ayahNumber
            );
            const nextOnPage = idx >= 0 ? mushafAyahs[idx + 1] : undefined;
            if (nextOnPage) {
              followAyahRef.current = { surahNumber: nextOnPage.surahNumber, ayahNumber: nextOnPage.number };
              followWordCursorRef.current = -1;
              setMushafFocusRef({ surahNumber: nextOnPage.surahNumber, ayahNumber: nextOnPage.number });
            } else if (mushafPage < 604) {
              setMushafPage((p) => Math.min(604, p + 1));
            }
          } else {
            const idx = ayahs.findIndex((a) => a.number === target!.ayahNumber);
            const nextAyah = idx >= 0 ? ayahs[idx + 1] : undefined;
            if (nextAyah) {
              followAyahRef.current = { surahNumber: selectedSurah, ayahNumber: nextAyah.number };
              followWordCursorRef.current = -1;
              setSelectedAyahNum(nextAyah.number);
            } else if (selectedSurah < 114) {
              setPendingJumpAyah(1);
              setSelectedSurah((s) => Math.min(114, s + 1));
            }
          }
        }
      }
    },
    [ayahs, flatVisibleWords, mushafAyahs, mushafFocusRef, mushafPage, scrollToWordKey, selectedAyahNum, selectedSurah, studioMode]
  );

  const openResumeDialog = useCallback(
    (opts: {
      engineLabel: string;
      badgeText: string;
      tone: SessionResumeData['tone'];
      durationSec?: number;
      summary: string;
      heardTranscript?: string;
      focusPoints?: GeminiTahsinFocusPoint[];
      practiceTip?: string;
      recordedUrl?: string | null;
      canLogKhatam: boolean;
      wordsFollowedOverride?: number;
    }) => {
      const isMushaf = studioMode === 'mushaf' && mushafAyahs.length > 0;
      const firstPageAyah = isMushaf ? mushafAyahs[0] : undefined;
      const lastPageAyah = isMushaf ? mushafAyahs[mushafAyahs.length - 1] : undefined;
      const fromNum = isMushaf
        ? (firstPageAyah?.number ?? 1)
        : (visibleAyahs[0]?.number ?? selectedAyahNum);
      const toNum = isMushaf
        ? (lastPageAyah?.number ?? fromNum)
        : studioMode === 'live'
          ? (visibleAyahs[visibleAyahs.length - 1]?.number ?? selectedAyahNum)
          : selectedAyahNum;
      const span = Math.max(1, toNum - fromNum + 1);
      const estPages = isMushaf ? 1 : Math.max(0.5, Math.round((span / 15) * 2) / 2);
      setKhatamModalNote('');
      setResumeData({
        surahNumber: isMushaf ? (firstPageAyah?.surahNumber ?? selectedSurah) : selectedSurah,
        surahName: isMushaf ? (firstPageAyah?.surahName ?? surahMeta.name) : surahMeta.name,
        fromAyah: fromNum,
        toAyah: toNum,
        pagesRead: estPages,
        juz: isMushaf ? mushafCurrentJuz : surahMeta.startJuz,
        engineLabel: opts.engineLabel,
        badgeText: opts.badgeText,
        tone: opts.tone,
        durationSec: opts.durationSec ?? lastDurationSec,
        wordsFollowed: opts.wordsFollowedOverride ?? followedKeysRef.current.size,
        totalWords: flatVisibleWords.length,
        summary: opts.summary,
        heardTranscript: opts.heardTranscript,
        focusPoints: opts.focusPoints ?? [],
        practiceTip: opts.practiceTip,
        recordedUrl: opts.recordedUrl ?? null,
        canLogKhatam: opts.canLogKhatam && autoKhatamPrompt,
      });
    },
    [
      autoKhatamPrompt,
      flatVisibleWords.length,
      lastDurationSec,
      mushafAyahs,
      mushafCurrentJuz,
      selectedAyahNum,
      selectedSurah,
      studioMode,
      surahMeta.name,
      surahMeta.startJuz,
      visibleAyahs,
    ]
  );

  const mapNoteToAspect = (raw: string): GeminiTahsinFocusPoint['aspect'] => {
    const low = raw.toLowerCase();
    if (low.includes('madd') || low.includes('mad') || low.includes('long') || low.includes('short')) return 'mad';
    if (low.includes('ghunnah') || low.includes('gemination') || low.includes('ikhfa') || low.includes('idgham') || low.includes('iqlab')) return 'ghunnah';
    if (low.includes('vowel') || low.includes('harakat') || low.includes('sub')) return 'harakat';
    if (low.includes('qalqalah') || low.includes('cons') || low.includes('letter') || low.includes('makhraj')) return 'makhraj';
    return 'kelancaran';
  };

  const resolveArabicWordAt = useCallback(
    (surahNum: number, ayahNum: number, zeroBasedIndex: number): string | null => {
      const candidate =
        (surahNum === surahRef.current ? ayahsRef.current.find((a) => a.number === ayahNum)?.arabic : undefined) ??
        mushafAyahs.find((a) => a.surahNumber === surahNum && a.number === ayahNum)?.arabic;
      if (!candidate) return null;
      const clean = stripLeadingBismillah(candidate, surahNum, ayahNum);
      const rawTokens = clean.split(/\s+/).filter(Boolean);
      const ordinals = buildQuranWordOrdinals(rawTokens);
      const tokIdx = ordinals.findIndex((ord) => ord === zeroBasedIndex);
      if (tokIdx < 0) return null;
      return splitWordAndWaqf(rawTokens[tokIdx]).base || rawTokens[tokIdx];
    },
    [mushafAyahs]
  );

  const appendMistakeItems = useCallback((fresh: PracticeMistakeItem[]) => {
    if (fresh.length === 0) return;
    setMistakeLog((prev) => {
      const seen = new Set<string>();
      const merged: PracticeMistakeItem[] = [];
      for (const item of [...fresh, ...prev]) {
        const key = `${item.source ?? 'gemini'}|${item.surahNumber}:${item.ayahNumber}|${item.word}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(item);
        if (merged.length >= 40) break;
      }
      saveMistakeLog(merged);
      return merged;
    });
  }, []);

  const logDrillToHistory = useCallback(
    (surahNum: number, ayahNum: number, loops: number) => {
      const meta = SURAHS.find((s) => s.number === surahNum);
      const stamp = new Date().toISOString().slice(0, 10);
      const tip =
        language === 'en'
          ? `Qari repeat drill (${loops}×)`
          : language === 'ar'
            ? `تدريب تكرار القارئ (${loops}×)`
            : `Latihan ulang Qari (${loops}×)`;
      appendMistakeItems([
        {
          id: `dr_${Date.now()}_${surahNum}_${ayahNum}`,
          surahNumber: surahNum,
          surahName: meta?.name ?? `Surah ${surahNum}`,
          ayahNumber: ayahNum,
          word: `${loops}×`,
          aspect: 'kelancaran',
          tip,
          createdAt: stamp,
          source: 'drill',
          repeatCount: loops,
        },
      ]);
    },
    [appendMistakeItems, language]
  );

  const handleEngineResult = useCallback(
    (result: EngineResult | null, ref: { surahNumber: number; ayahNumber: number }) => {
      setEngineResult(result);
      setEngineRef(result ? ref : null);
      if (!result) return;
      // Clear temporary live-follow marks so only validated TajweedFormer highlights stand.
      resetAutoFollow();
      setTajweedLivePreview(null);
      const flaggedMap = getEngineFlaggedWordMap(result);
      const flagCount = countEngineFlags(result);
      if (flaggedMap.size > 0) {
        const meta = SURAHS.find((s) => s.number === ref.surahNumber);
        const stamp = new Date().toISOString().slice(0, 10);
        const fresh: PracticeMistakeItem[] = [];
        flaggedMap.forEach((notes, wordIdx) => {
          const arabicWord =
            resolveArabicWordAt(ref.surahNumber, ref.ayahNumber, wordIdx) ??
            (language === 'en' ? `Word ${wordIdx + 1}` : language === 'ar' ? `كلمة ${wordIdx + 1}` : `Kata ${wordIdx + 1}`);
          const noteStr = notes.join(', ');
          fresh.push({
            id: `ql_${Date.now()}_${ref.surahNumber}_${ref.ayahNumber}_${wordIdx}`,
            surahNumber: ref.surahNumber,
            surahName: meta?.name ?? `Surah ${ref.surahNumber}`,
            ayahNumber: ref.ayahNumber,
            word: arabicWord,
            aspect: mapNoteToAspect(noteStr),
            tip: noteStr,
            createdAt: stamp,
            source: 'quranlab',
          });
        });
        appendMistakeItems(fresh);
      }
      const clean = flagCount === 0;
      if (clean && (studioMode === 'focus' || studioMode === 'mushaf')) {
        scheduleAutoAdvanceOnPassRef.current?.(ref.surahNumber, ref.ayahNumber, 1300);
        return;
      }
      openResumeDialog({
        engineLabel: 'TajweedFormer',
        badgeText: clean
          ? language === 'en'
            ? 'Clean Take'
            : language === 'ar'
              ? 'قراءة صحيحة'
              : 'Bacaan Baik'
          : language === 'en'
            ? 'Needs Review'
            : language === 'ar'
              ? 'تحتاج مراجعة'
              : 'Perlu Latihan',
        tone: clean ? 'kuat' : 'perlu_latihan',
        summary: clean
          ? 'Seluruh pemeriksaan akustik TajweedFormer selesai tanpa catatan perbaikan pada ayat ini.'
          : `TajweedFormer menandai ${flagCount} titik tajwid yang disarankan untuk dilatih kembali pada teks mushaf.`,
        canLogKhatam: clean,
      });
    },
    [appendMistakeItems, language, openResumeDialog, resetAutoFollow, resolveArabicWordAt, studioMode]
  );

  const handleNabrStatuses = useCallback(
    (state: NabrWordHighlightState | null) => {
      nabrLatestStateRef.current = state;
      setNabrState(state);
      if (!state) {
        nabrPromptedKeyRef.current = '';
        loggedNabrMistakeKeysRef.current.clear();
        setNabrTutorDismissedId(null);
        if (nabrPauseTimerRef.current !== null) {
          window.clearTimeout(nabrPauseTimerRef.current);
          nabrPauseTimerRef.current = null;
        }
        nabrOrchestratorRef.current?.cancel();
        return;
      }
      if (state.mistakes.length > 0) {
        const stamp = new Date().toISOString().slice(0, 10);
        const fresh: PracticeMistakeItem[] = [];
        for (const m of state.mistakes) {
          const dedupeKey = `${state.sessionId}:${m.chapter}:${m.verse}:${m.word}:${m.kind}`;
          if (loggedNabrMistakeKeysRef.current.has(dedupeKey)) continue;
          loggedNabrMistakeKeysRef.current.add(dedupeKey);
          const meta = SURAHS.find((s) => s.number === m.chapter);
          const arabicWord =
            resolveArabicWordAt(m.chapter, m.verse, Math.max(0, m.word - 1)) ??
            (language === 'en' ? `Word ${m.word}` : language === 'ar' ? `كلمة ${m.word}` : `Kata ${m.word}`);
          const tipText = m.message || `${m.kind}${m.errorCode ? ` (${m.errorCode})` : ''}`;
          fresh.push({
            id: `nb_${Date.now()}_${m.chapter}_${m.verse}_${m.word}_${m.kind}`,
            surahNumber: m.chapter,
            surahName: meta?.name ?? `Surah ${m.chapter}`,
            ayahNumber: m.verse,
            word: arabicWord,
            aspect: m.kind === 'letter' ? 'makhraj' : m.kind === 'substitution' ? 'harakat' : mapNoteToAspect(tipText),
            tip: tipText,
            createdAt: stamp,
            source: 'nabr',
          });
        }
        if (fresh.length > 0) appendMistakeItems(fresh);
      }

      // Sync Nabr Live's authoritative backend assessments into AI Coach · Gemini in real time.
      const orch = nabrOrchestratorRef.current;
      if (orch) {
        const curSnap = orch.getSnapshot();
        const anchorSurah = state.position?.chapter ?? state.surahNumber;
        const anchorAyah = state.position?.verse ?? state.startAyah;
        const meta = SURAHS.find((s) => s.number === anchorSurah);
        if (curSnap.status === 'idle' || curSnap.status === 'cancelled') {
          orch.startSession(anchorSurah, anchorAyah, meta?.name);
        }
        const ingested = orch.ingestNabrState({
          state,
          surahName: meta?.name,
          resolveWordLabel: resolveArabicWordAt,
        });
        if (ingested.length > 0 || state.surahFinished) {
          if (nabrPauseTimerRef.current !== null) {
            window.clearTimeout(nabrPauseTimerRef.current);
          }
          // Gentle debounce so Gemini Coach speaks right after the learner pauses, not mid-word.
          const delayMs = state.surahFinished ? 150 : 1800;
          nabrPauseTimerRef.current = window.setTimeout(() => {
            nabrPauseTimerRef.current = null;
            orch.setNaturalPause(true);
          }, delayMs);
        }
      }
    },
    [appendMistakeItems, language, resolveArabicWordAt]
  );

  const handleTilawaStatuses = useCallback(
    (state: TilawaWordHighlightState | null) => {
      setTilawaState(state);
      if (!state) {
        loggedTilawaMistakeKeysRef.current.clear();
        setTilawaTutorDismissedId(null);
        return;
      }
      if (state.mistakes.length > 0) {
        const stamp = new Date().toISOString().slice(0, 10);
        const fresh: PracticeMistakeItem[] = [];
        for (const m of state.mistakes) {
          if (m.provisionalDue) continue;
          const dedupeKey = `${state.sessionId}:${m.id}`;
          if (loggedTilawaMistakeKeysRef.current.has(dedupeKey)) continue;
          loggedTilawaMistakeKeysRef.current.add(dedupeKey);
          const meta = SURAHS.find((s) => s.number === m.surah);
          const arabicWord =
            resolveArabicWordAt(m.surah, m.ayah, Math.max(0, m.word - 1)) ??
            (language === 'en' ? `Word ${m.word}` : language === 'ar' ? `كلمة ${m.word}` : `Kata ${m.word}`);
          fresh.push({
            id: `tl_${Date.now()}_${m.surah}_${m.ayah}_${m.word}_${m.errorClass}`,
            surahNumber: m.surah,
            surahName: meta?.name ?? `Surah ${m.surah}`,
            ayahNumber: m.ayah,
            word: arabicWord,
            aspect: mapNoteToAspect(m.errorClass || m.message),
            tip: m.message,
            createdAt: stamp,
            source: 'tilawa',
          });
        }
        if (fresh.length > 0) appendMistakeItems(fresh);
      }
    },
    [appendMistakeItems, language, resolveArabicWordAt]
  );

  // Scrolls only when the tracked word leaves the comfortable reading area (never per word).
  const ensureAyahInView = useCallback(
    (surahNum: number, ayahNum: number) => {
      const prefix = `${surahNum}:${ayahNum}:`;
      let target: HTMLElement | null = null;
      for (const map of [wordElRefs.current, fsWordElRefs.current]) {
        for (const key of Object.keys(map)) {
          if (!key.startsWith(prefix)) continue;
          const el = map[key];
          if (el) {
            target = el;
            break;
          }
        }
        if (target) break;
      }
      if (!target) return;
      const container = fullscreenPopup ? fullscreenScrollRef.current : null;
      const rect = target.getBoundingClientRect();
      const bounds = container
        ? container.getBoundingClientRect()
        : { top: 0, bottom: window.innerHeight };
      const topMargin = 96;
      const bottomMargin = 176;
      if (rect.top >= bounds.top + topMargin && rect.bottom <= bounds.bottom - bottomMargin) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    },
    [fullscreenPopup]
  );

  // Live Nabr follow: stay strictly locked to the current ayah or advance only sequentially
  // (never jump across ayahs on identical-sounding words). Auto-load next page in Mushaf mode.
  useEffect(() => {
    if (!nabrState || activeEngine !== 'nabr' || !autoScrollFollow) return;
    const parsed = nabrState.activeKey ? parseNabrWordKey(nabrState.activeKey) : null;
    if (!parsed) return;

    if (studioMode === 'mushaf') {
      const onPage = mushafAyahs.some(
        (a) => a.surahNumber === parsed.chapter && a.number === parsed.verse
      );
      if (onPage) {
        setMushafFocusRef((prev) => {
          if (!prev) return { surahNumber: parsed.chapter, ayahNumber: parsed.verse };
          if (prev.surahNumber === parsed.chapter && prev.ayahNumber === parsed.verse) return prev;
          if (prev.surahNumber === parsed.chapter && parsed.verse === prev.ayahNumber + 1) {
            return { surahNumber: parsed.chapter, ayahNumber: parsed.verse };
          }
          return prev;
        });
        const raf = window.requestAnimationFrame(() => ensureAyahInView(parsed.chapter, parsed.verse));
        return () => window.cancelAnimationFrame(raf);
      }
      const lastPageAyah = mushafAyahs[mushafAyahs.length - 1];
      const movedPastPage =
        lastPageAyah &&
        ((parsed.chapter === lastPageAyah.surahNumber && parsed.verse > lastPageAyah.number) ||
          parsed.chapter === lastPageAyah.surahNumber + 1);
      if (movedPastPage && mushafPage < 604 && !nabrState.surahFinished) {
        setMushafPage((p) => Math.min(604, p + 1));
      }
      return;
    }

    if (parsed.chapter !== selectedSurah) return;
    if (studioMode === 'focus') {
      if (parsed.verse !== selectedAyahNum) return;
    } else if (studioMode === 'live') {
      if (parsed.verse === selectedAyahNum + 1) {
        setSelectedAyahNum(parsed.verse);
      } else if (parsed.verse !== selectedAyahNum) {
        return;
      }
    }
    const raf = window.requestAnimationFrame(() => ensureAyahInView(parsed.chapter, parsed.verse));
    return () => window.cancelAnimationFrame(raf);
  }, [
    activeEngine,
    autoScrollFollow,
    ensureAyahInView,
    mushafAyahs,
    mushafPage,
    nabrState,
    selectedAyahNum,
    selectedSurah,
    studioMode,
  ]);

  // Live Tilawa follow: stay locked to the current ayah, advance sequentially across ayahs/surahs,
  // and auto-load the next Mushaf page across all 30 juz.
  useEffect(() => {
    if (!tilawaState || activeEngine !== 'tilawa' || !autoScrollFollow) return;
    const parsed = tilawaState.activeKey ? parseTilawaWordKey(tilawaState.activeKey) : null;
    if (!parsed) return;

    if (studioMode === 'mushaf') {
      const onPage = mushafAyahs.some(
        (a) => a.surahNumber === parsed.surah && a.number === parsed.ayah
      );
      if (onPage) {
        setMushafFocusRef((prev) => {
          if (!prev) return { surahNumber: parsed.surah, ayahNumber: parsed.ayah };
          if (prev.surahNumber === parsed.surah && prev.ayahNumber === parsed.ayah) return prev;
          if (tilawaState.mode === 'free' && tilawaState.trackerState === 'locked') {
            return { surahNumber: parsed.surah, ayahNumber: parsed.ayah };
          }
          if (prev.surahNumber === parsed.surah && parsed.ayah === prev.ayahNumber + 1) {
            return { surahNumber: parsed.surah, ayahNumber: parsed.ayah };
          }
          // Multi-surah Mushaf pages (e.g. Juz 30 pages 582–604: 112 -> 113 -> 114).
          if (parsed.surah === prev.surahNumber + 1 && parsed.ayah === 1) {
            return { surahNumber: parsed.surah, ayahNumber: parsed.ayah };
          }
          return prev;
        });
        const raf = window.requestAnimationFrame(() => ensureAyahInView(parsed.surah, parsed.ayah));
        return () => window.cancelAnimationFrame(raf);
      }
      if (tilawaState.mode === 'free' && tilawaState.trackerState === 'locked') {
        const targetMeta = SURAHS.find((s) => s.number === parsed.surah);
        if (targetMeta?.startPage && targetMeta.startPage !== mushafPage) {
          setMushafPage(targetMeta.startPage);
          setMushafFocusRef({ surahNumber: parsed.surah, ayahNumber: parsed.ayah });
        }
        return;
      }
      const lastPageAyah = mushafAyahs[mushafAyahs.length - 1];
      const movedPastPage =
        lastPageAyah &&
        ((parsed.surah === lastPageAyah.surahNumber && parsed.ayah > lastPageAyah.number) ||
          parsed.surah === lastPageAyah.surahNumber + 1);
      if (movedPastPage && mushafPage < 604) {
        setMushafPage((p) => Math.min(604, p + 1));
      }
      return;
    }

    if (parsed.surah !== selectedSurah) {
      if (tilawaState.mode === 'free' && tilawaState.trackerState === 'locked') {
        tilawaAutoJumpRef.current = parsed.surah;
        setPendingJumpAyah(parsed.ayah);
        setSelectedSurah(parsed.surah);
      }
      return;
    }
    if (studioMode === 'focus') {
      if (tilawaState.mode === 'free' && tilawaState.trackerState === 'locked' && parsed.ayah !== selectedAyahNum) {
        setSelectedAyahNum(parsed.ayah);
      } else if (parsed.ayah !== selectedAyahNum) {
        return;
      }
    } else if (studioMode === 'live') {
      if (tilawaState.mode === 'free' && tilawaState.trackerState === 'locked' && parsed.ayah !== selectedAyahNum) {
        setSelectedAyahNum(parsed.ayah);
      } else if (parsed.ayah === selectedAyahNum + 1) {
        setSelectedAyahNum(parsed.ayah);
      } else if (parsed.ayah !== selectedAyahNum) {
        return;
      }
    }
    const raf = window.requestAnimationFrame(() => ensureAyahInView(parsed.surah, parsed.ayah));
    return () => window.cancelAnimationFrame(raf);
  }, [
    activeEngine,
    autoScrollFollow,
    ensureAyahInView,
    mushafAyahs,
    mushafPage,
    selectedAyahNum,
    selectedSurah,
    studioMode,
    tilawaState,
  ]);

  // Resume + auto-advance for Pro Nabr Live once the surah finishes (exit_code 8).
  useEffect(() => {
    if (!nabrState || activeEngine !== 'nabr' || !nabrState.surahFinished) return;
    if (nabrState.confirmedKeys.size === 0) return;
    const key = `${nabrState.sessionId}:${nabrState.surahNumber}:${nabrState.startAyah}`;
    if (nabrPromptedKeyRef.current === key) return;

    const clean = nabrState.incorrectKeys.size === 0 && nabrState.skippedKeys.size === 0;
    const timer = window.setTimeout(() => {
      nabrPromptedKeyRef.current = key;
      if (clean && (studioMode === 'mushaf' || isLiveReciting)) {
        if (studioMode === 'mushaf' && mushafPage < 604) {
          setMushafPage((p) => Math.min(604, p + 1));
          showToast(
            language === 'en'
              ? `Surah complete · Loading page ${mushafPage + 1}`
              : language === 'ar'
                ? `اكتملت السورة · تحميل صفحة ${mushafPage + 1}`
                : `Surah selesai · Memuat halaman ${mushafPage + 1}`
          );
          return;
        }
        if (selectedSurah < 114) {
          const nextMeta = SURAHS.find((s) => s.number === selectedSurah + 1);
          setPendingJumpAyah(1);
          setSelectedSurah((s) => Math.min(114, s + 1));
          showToast(
            language === 'en'
              ? `Surah complete · Loading ${nextMeta?.name ?? `Surah ${selectedSurah + 1}`}`
              : language === 'ar'
                ? `اكتملت السورة · تحميل ${nextMeta?.arabicName ?? `سورة ${selectedSurah + 1}`}`
                : `Surah selesai · Memuat ${nextMeta?.name ?? `Surah ${selectedSurah + 1}`}`
          );
          return;
        }
      }
      openResumeDialog({
        engineLabel: 'Nabr Live (Pro)',
        badgeText:
          language === 'en' ? 'Surah Complete' : language === 'ar' ? 'اكتملت السورة' : 'Surah Selesai',
        tone: clean ? 'kuat' : 'perlu_latihan',
        wordsFollowedOverride: nabrState.confirmedKeys.size,
        summary: `Nabr Live mengonfirmasi ${nabrState.confirmedKeys.size} kata pada bacaanmu${
          nabrState.mistakes.length > 0 ? ` dengan ${nabrState.mistakes.length} catatan koreksi` : ''
        }.`,
        canLogKhatam: clean,
      });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [activeEngine, isLiveReciting, language, mushafPage, nabrState, openResumeDialog, selectedSurah, showToast, studioMode]);

  const cancelPendingAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const clearHighlights = useCallback(() => {
    cancelPendingAutoAdvance();
    setEngineResult(null);
    setEngineRef(null);
    setNabrState(null);
    setTilawaState(null);
    setGeminiFocusMap({});
    setGeminiFocusRef(null);
    resetAutoFollow();
  }, [cancelPendingAutoAdvance, resetAutoFollow]);

  const advanceAfterPass = useCallback(
    (fromSurah: number, fromAyah: number) => {
      cancelPendingAutoAdvance();
      setResumeData(null);
      clearHighlights();
      if (studioMode === 'mushaf') {
        const idx = mushafAyahsRef.current.findIndex(
          (a) => a.surahNumber === fromSurah && a.number === fromAyah
        );
        const nextOnPage = idx >= 0 ? mushafAyahsRef.current[idx + 1] : undefined;
        if (nextOnPage) {
          setMushafFocusRef({ surahNumber: nextOnPage.surahNumber, ayahNumber: nextOnPage.number });
          followAyahRef.current = { surahNumber: nextOnPage.surahNumber, ayahNumber: nextOnPage.number };
          followWordCursorRef.current = -1;
          window.requestAnimationFrame(() => ensureAyahInView(nextOnPage.surahNumber, nextOnPage.number));
          showToast(
            language === 'en'
              ? `Passed · Next: ${nextOnPage.surahName}:${nextOnPage.number}`
              : language === 'ar'
                ? `أحسنت · التالية: ${nextOnPage.surahName}:${nextOnPage.number}`
                : `Lulus · Lanjut ke ${nextOnPage.surahName}:${nextOnPage.number}`
          );
          return;
        }
        if (mushafPageRef.current < 604) {
          const nextPg = Math.min(604, mushafPageRef.current + 1);
          setMushafPage(nextPg);
          showToast(
            language === 'en'
              ? `Passed · Loading page ${nextPg}`
              : language === 'ar'
                ? `أحسنت · تحميل صفحة ${nextPg}`
                : `Lulus · Memuat halaman ${nextPg}`
          );
        }
        return;
      }

      const nextAyahNum = fromAyah + 1;
      if (ayahsRef.current.some((a) => a.number === nextAyahNum)) {
        setSelectedAyahNum(nextAyahNum);
        followAyahRef.current = { surahNumber: fromSurah, ayahNumber: nextAyahNum };
        followWordCursorRef.current = -1;
        window.requestAnimationFrame(() => ensureAyahInView(fromSurah, nextAyahNum));
        showToast(
          language === 'en'
            ? `Passed · Moving to ayah ${nextAyahNum}`
            : language === 'ar'
              ? `أحسنت · الانتقال إلى الآية ${nextAyahNum}`
              : `Lulus · Lanjut ke ayat ${nextAyahNum}`
        );
      } else if (fromSurah < 114) {
        const nextMeta = SURAHS.find((s) => s.number === fromSurah + 1);
        setPendingJumpAyah(1);
        setSelectedSurah(fromSurah + 1);
        showToast(
          language === 'en'
            ? `Surah complete · Loading ${nextMeta?.name ?? `Surah ${fromSurah + 1}`}`
            : language === 'ar'
              ? `اكتملت السورة · تحميل ${nextMeta?.arabicName ?? `سورة ${fromSurah + 1}`}`
              : `Surah selesai · Memuat ${nextMeta?.name ?? `Surah ${fromSurah + 1}`}`
        );
      }
    },
    [cancelPendingAutoAdvance, clearHighlights, ensureAyahInView, language, showToast, studioMode]
  );

  const scheduleAutoAdvanceOnPass = useCallback(
    (fromSurah: number, fromAyah: number, delayMs = 1400) => {
      cancelPendingAutoAdvance();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        autoAdvanceTimerRef.current = null;
        advanceAfterPass(fromSurah, fromAyah);
      }, delayMs);
    },
    [advanceAfterPass, cancelPendingAutoAdvance]
  );

  const handleGeminiFeedback = useCallback(
    (fb: GeminiTahsinFeedback, durationSec: number, mode: 'live_chunk' | 'final_take' = 'final_take') => {
      setLastDurationSec(durationSec);
      const target =
        studioMode === 'mushaf' && mushafFocusAyah
          ? { surahNumber: mushafFocusAyah.surahNumber, ayahNumber: mushafFocusAyah.number }
          : { surahNumber: selectedSurah, ayahNumber: selectedAyahNum };
      const map: Record<string, string> = {};
      for (const fp of fb.focusPoints) {
        const key = normalizeArabicMatch(fp.word);
        if (key) map[key] = fp.tip;
      }
      setGeminiFocusMap(map);
      setGeminiFocusRef(Object.keys(map).length > 0 ? target : null);

      if (mode === 'live_chunk') return;

      if (fb.focusPoints.length > 0) {
        const stamp = new Date().toISOString().slice(0, 10);
        const targetMeta = SURAHS.find((s) => s.number === target.surahNumber) ?? surahMeta;
        setMistakeLog((prev) => {
          const fresh: PracticeMistakeItem[] = fb.focusPoints.map((fp, i) => ({
            id: `mk_${Date.now()}_${i}`,
            surahNumber: target.surahNumber,
            surahName: targetMeta.name,
            ayahNumber: target.ayahNumber,
            word: fp.word,
            aspect: fp.aspect,
            tip: fp.tip,
            createdAt: stamp,
            source: 'gemini',
          }));
          const merged = [...fresh, ...prev].slice(0, 40);
          saveMistakeLog(merged);
          return merged;
        });
      }

      void addTahsinLog({
        surahNumber: target.surahNumber,
        surahName: (SURAHS.find((s) => s.number === target.surahNumber) ?? surahMeta).name,
        ayahNumber: target.ayahNumber,
        overallScore: accuracyHintToScore(fb.accuracyHint),
        summary: fb.summary || fb.practiceTip || 'Sesi latihan AI Tahsin Coach (Gemini)',
      });
      void addXp(10);
    },
    [addTahsinLog, addXp, mushafFocusAyah, selectedAyahNum, selectedSurah, studioMode, surahMeta]
  );

  const handleGeminiSessionResume = useCallback(
    (payload: { feedback: GeminiTahsinFeedback; durationSec: number; recordedUrl: string | null }) => {
      const fb = payload.feedback;
      const passed = fb.accuracyHint === 'kuat' || fb.accuracyHint === 'baik';
      const target =
        studioMode === 'mushaf' && mushafFocusAyah
          ? { surahNumber: mushafFocusAyah.surahNumber, ayahNumber: mushafFocusAyah.number }
          : { surahNumber: selectedSurah, ayahNumber: selectedAyahNum };
      const badgeText =
        fb.accuracyHint === 'kuat'
          ? language === 'en'
            ? 'Strong Flow'
            : language === 'ar'
              ? 'تلاوة متقنة'
              : 'Bacaan Kuat'
          : fb.accuracyHint === 'baik'
            ? language === 'en'
              ? 'Clear & Good'
              : language === 'ar'
                ? 'جيدة وواضحة'
                : 'Baik & Jelas'
            : language === 'en'
              ? 'Keep Practicing'
              : language === 'ar'
                ? 'تحتاج مراجعة'
                : 'Perlu Latihan';
      // Always show Gemini AI Tutor / Ustadz review at end of recitation — including passing auto-advanced takes.
      setGeminiReviewBanner({
        id: `gm_${Date.now()}`,
        badgeText,
        tone: fb.accuracyHint,
        summary:
          fb.summary ||
          (passed
            ? language === 'en'
              ? 'MashaAllah, smooth recitation. Keep your steady pace and listening habit.'
              : language === 'ar'
                ? 'ما شاء الله، تلاوة متزنة. واصل الحفاظ على الهدوء ومتابعة القارئ.'
                : 'MasyaAllah, bacaanmu terdengar lancar. Pertahankan tempo yang tenang dan simak Qari.'
            : language === 'en'
              ? 'Good effort — practice the highlighted spots calmly and listen to the Qari.'
              : language === 'ar'
                ? 'أحسنت المحاولة — راجع المواضع المظللة بهدوء واستمع للقارئ.'
                : 'Usaha yang baik — latih kembali bagian yang ditandai dengan tenang bersama audio Qari.'),
        practiceTip: fb.practiceTip,
        surahNumber: target.surahNumber,
        ayahNumber: target.ayahNumber,
      });
      if (passed && (studioMode === 'focus' || studioMode === 'mushaf')) {
        scheduleAutoAdvanceOnPass(target.surahNumber, target.ayahNumber, 1400);
        return;
      }
      openResumeDialog({
        engineLabel: 'AI Coach · Gemini',
        badgeText,
        tone: fb.accuracyHint,
        durationSec: payload.durationSec,
        summary: fb.summary,
        heardTranscript: fb.heardTranscript,
        focusPoints: fb.focusPoints,
        practiceTip: fb.practiceTip,
        recordedUrl: payload.recordedUrl,
        canLogKhatam: passed,
      });
    },
    [language, mushafFocusAyah, openResumeDialog, scheduleAutoAdvanceOnPass, selectedAyahNum, selectedSurah, studioMode]
  );

  const handleConfirmAutoKhatam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resumeData) return;
    setKhatamModalSaving(true);
    try {
      await addTadarusLog({
        surahNumber: resumeData.surahNumber,
        surahName: resumeData.surahName,
        fromAyah: resumeData.fromAyah,
        toAyah: resumeData.toAyah,
        pagesRead: Math.max(0.5, resumeData.pagesRead),
        juz: resumeData.juz,
        note: khatamModalNote.trim() || `Tahsin (${resumeData.engineLabel})`,
        dateKey: new Date().toISOString().slice(0, 10),
      });
      await addXp(15);
      showToast(c.autoKhatamSaved);
      const nextAyahNum = resumeData.toAyah + 1;
      setResumeData(null);
      clearHighlights();
      if (studioMode === 'mushaf') {
        if (mushafPage < 604) {
          setMushafPage((p) => Math.min(604, p + 1));
        }
      } else if (ayahsRef.current.some((a) => a.number === nextAyahNum)) {
        setSelectedAyahNum(nextAyahNum);
      }
    } finally {
      setKhatamModalSaving(false);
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
            if (surahRef.current < 114) {
              const nextSurahNum = surahRef.current + 1;
              pendingAutoPlaySurahRef.current = { surahNumber: nextSurahNum, slow, qari: overrideQari };
              setPendingJumpAyah(1);
              setSelectedSurah(nextSurahNum);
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

  const playMushafSequence = useCallback(
    (targetSurah: number, targetAyah: number, slow: boolean, overrideQari?: QariId) => {
      const list = mushafAyahsRef.current;
      const target = list.find((a) => a.surahNumber === targetSurah && a.number === targetAyah);
      if (!target) {
        stopQariPlayback();
        return;
      }
      setMushafFocusRef({ surahNumber: targetSurah, ayahNumber: targetAyah });
      followAyahRef.current = { surahNumber: targetSurah, ayahNumber: targetAyah };
      followWordCursorRef.current = -1;
      setSlowQari(slow);
      autoPlayActiveRef.current = true;
      window.requestAnimationFrame(() => ensureAyahInView(targetSurah, targetAyah));
      playArabicWithFallback({
        text: stripLeadingBismillah(target.arabic, targetSurah, targetAyah),
        surahNumber: targetSurah,
        ayahNumber: targetAyah,
        qariId: overrideQari ?? prefsRef.current.qari,
        slow,
        audioRef: qariAudioRef,
        onStart: () => setPlayingQari(true),
        onEnd: () => {
          if (!autoPlayActiveRef.current) {
            setPlayingQari(false);
            return;
          }
          if (prefsRef.current.autoPlayNext) {
            const idx = mushafAyahsRef.current.findIndex(
              (a) => a.surahNumber === targetSurah && a.number === targetAyah
            );
            const nextOnPage = idx >= 0 ? mushafAyahsRef.current[idx + 1] : undefined;
            if (nextOnPage) {
              playMushafSequence(nextOnPage.surahNumber, nextOnPage.number, slow, overrideQari);
              return;
            }
            if (mushafPageRef.current < 604) {
              const nextPg = Math.min(604, mushafPageRef.current + 1);
              pendingAutoPlayPageRef.current = { page: nextPg, slow, qari: overrideQari };
              setMushafPage(nextPg);
              return;
            }
          }
          autoPlayActiveRef.current = false;
          setPlayingQari(false);
        },
        onError: () => {
          autoPlayActiveRef.current = false;
          setPlayingQari(false);
          showToast(c.audioFailed);
        },
      });
    },
    [c.audioFailed, ensureAyahInView, showToast, stopQariPlayback]
  );

  const playReferenceAudio = useCallback(
    (slow = false) => {
      if (playingQari && slowQari === slow) {
        pendingAutoPlaySurahRef.current = null;
        pendingAutoPlayPageRef.current = null;
        stopQariPlayback();
        return;
      }
      if (studioMode === 'mushaf' && mushafFocusAyah) {
        playMushafSequence(mushafFocusAyah.surahNumber, mushafFocusAyah.number, slow);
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
    },
    [c.audioOffline, currentAyah, mushafFocusAyah, playAyahSequence, playMushafSequence, playingQari, showToast, slowQari, stopQariPlayback, studioMode]
  );

  useEffect(() => {
    playAyahSequenceRef.current = playAyahSequence;
  }, [playAyahSequence]);
  useEffect(() => {
    playMushafSequenceRef.current = playMushafSequence;
  }, [playMushafSequence]);
  useEffect(() => {
    scheduleAutoAdvanceOnPassRef.current = scheduleAutoAdvanceOnPass;
  }, [scheduleAutoAdvanceOnPass]);

  const goToAyahOffset = useCallback(
    (delta: number) => {
      const target = ayahsRef.current.find((a) => a.number === selectedAyahNum + delta);
      if (!target) return;
      cancelPendingAutoAdvance();
      setSelectedAyahNum(target.number);
      followAyahRef.current = { surahNumber: surahRef.current, ayahNumber: target.number };
      followWordCursorRef.current = -1;
      setGeminiFocusMap({});
      setGeminiFocusRef(null);
      if (playingQari) playAyahSequence(target.number, slowQari);
    },
    [cancelPendingAutoAdvance, playAyahSequence, playingQari, selectedAyahNum, slowQari]
  );

  const recordReadingVisit = useCallback(
    (entry: { surahNumber: number; surahName: string; ayahNumber: number; mushafPage: number; mode: StudioMode }) => {
      const nowIso = new Date().toISOString();
      setReadingHistory((prev) => {
        const filtered = prev.filter(
          (item) =>
            !(
              item.mode === entry.mode &&
              (entry.mode === 'mushaf'
                ? item.mushafPage === entry.mushafPage
                : item.surahNumber === entry.surahNumber && item.ayahNumber === entry.ayahNumber)
            )
        );
        const next: ReadingHistoryItem[] = [
          {
            id: `rh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            surahNumber: entry.surahNumber,
            surahName: entry.surahName,
            ayahNumber: entry.ayahNumber,
            mushafPage: entry.mushafPage,
            mode: entry.mode,
            visitedAt: nowIso,
          },
          ...filtered,
        ].slice(0, 30);
        saveReadingHistory(next);
        return next;
      });
      void saveLastRead(entry.surahNumber, entry.ayahNumber);
    },
    [saveLastRead]
  );

  // Track reading visits automatically after the user dismisses/picks from the Start popup
  useEffect(() => {
    if (!hasChosenStart || tab !== 'tahsin') return;
    const timer = window.setTimeout(() => {
      if (studioMode === 'mushaf') {
        const first = mushafAyahs[0];
        const sNum = first?.surahNumber ?? selectedSurah;
        const sName = first?.surahName ?? surahMeta.name;
        const aNum = first?.number ?? 1;
        recordReadingVisit({
          surahNumber: sNum,
          surahName: sName,
          ayahNumber: aNum,
          mushafPage,
          mode: 'mushaf',
        });
      } else if (ayahs.length > 0) {
        const page = surahMeta.startPage ?? 1;
        recordReadingVisit({
          surahNumber: selectedSurah,
          surahName: surahMeta.name,
          ayahNumber: selectedAyahNum,
          mushafPage: page,
          mode: studioMode,
        });
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [hasChosenStart, tab, studioMode, mushafPage, mushafAyahs, selectedSurah, selectedAyahNum, ayahs.length, surahMeta.name, surahMeta.startPage, recordReadingVisit]);

  // Smart resume point calculated from the user's latest Setoran Khatam log
  const khatamResumeTarget = useMemo(() => {
    if (tadarusLogs.length > 0) {
      const sorted = [...tadarusLogs].sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || ''));
      const latest = sorted[0];
      const meta = SURAHS.find((s) => s.number === latest.surahNumber) ?? SURAHS[0];
      let nextSurah = meta;
      let nextAyah = latest.toAyah + 1;
      if (nextAyah > meta.ayahCount) {
        if (meta.number < 114) {
          nextSurah = SURAHS.find((s) => s.number === meta.number + 1) ?? SURAHS[0];
          nextAyah = 1;
        } else {
          nextSurah = SURAHS[0];
          nextAyah = 1;
        }
      }
      return {
        source: 'khatam' as const,
        latestLog: latest,
        surahNumber: nextSurah.number,
        surahName: nextSurah.name,
        ayahNumber: nextAyah,
        mushafPage: nextSurah.startPage ?? 1,
      };
    }
    if (readingHistory.length > 0) {
      const h = readingHistory[0];
      return {
        source: 'recent' as const,
        latestLog: null,
        surahNumber: h.surahNumber,
        surahName: h.surahName,
        ayahNumber: h.ayahNumber,
        mushafPage: h.mushafPage,
      };
    }
    if (lastReadSurah > 0 && (lastReadSurah !== 1 || lastReadAyah > 1)) {
      const meta = SURAHS.find((s) => s.number === lastReadSurah) ?? SURAHS[0];
      return {
        source: 'recent' as const,
        latestLog: null,
        surahNumber: meta.number,
        surahName: meta.name,
        ayahNumber: lastReadAyah || 1,
        mushafPage: meta.startPage ?? 1,
      };
    }
    return null;
  }, [tadarusLogs, readingHistory, lastReadSurah, lastReadAyah]);

  const jumpToSurahAyah = useCallback(
    (surahNum: number, ayahNum: number, opts?: { mode?: StudioMode; page?: number }) => {
      const targetMode = opts?.mode ?? studioMode;
      const meta = SURAHS.find((s) => s.number === surahNum) ?? SURAHS[0];
      setTab('tahsin');
      setGeminiFocusMap({});
      clearHighlights();
      setNavOpen(false);
      setHistoryOpen(false);
      if (opts?.mode && opts.mode !== studioMode) {
        selectStudioMode(opts.mode);
      }
      if (targetMode === 'mushaf') {
        const pg = opts?.page ?? meta.startPage ?? 1;
        setMushafPage(pg);
        setMushafPageInput(String(pg));
        setMushafFocusRef({ surahNumber: surahNum, ayahNumber: ayahNum });
        lastMushafSyncedSurahRef.current = surahNum;
      }
      if (surahNum === selectedSurah) {
        setSelectedAyahNum(ayahNum);
      } else {
        setPendingJumpAyah(ayahNum);
        setSelectedSurah(surahNum);
      }
      recordReadingVisit({
        surahNumber: surahNum,
        surahName: meta.name,
        ayahNumber: ayahNum,
        mushafPage: opts?.page ?? meta.startPage ?? 1,
        mode: targetMode,
      });
    },
    [clearHighlights, recordReadingVisit, selectStudioMode, selectedSurah, studioMode]
  );

  const startQariLoopDrill = useCallback(
    (surahNum: number, ayahNum: number, loops: number = 3) => {
      const normalizedLoops: 1 | 3 | 5 | 10 = loops >= 10 ? 10 : loops >= 5 ? 5 : loops >= 3 ? 3 : 1;
      const meta = SURAHS.find((s) => s.number === surahNum);
      setRepeatCount(normalizedLoops);
      setLoopStart(ayahNum);
      setLoopEnd(ayahNum);
      setLoopIter(0);
      repeatCountRef.current = normalizedLoops;
      loopStartRef.current = ayahNum;
      loopEndRef.current = ayahNum;
      loopIterRef.current = 0;
      logDrillToHistory(surahNum, ayahNum, normalizedLoops);
      showToast(
        language === 'en'
          ? `Looping Qari ${normalizedLoops}× · ${meta?.name ?? `Surah ${surahNum}`}:${ayahNum}`
          : language === 'ar'
            ? `تكرار القارئ ${normalizedLoops}× · ${meta?.name ?? `سورة ${surahNum}`}:${ayahNum}`
            : `Ulang Qari ${normalizedLoops}× · ${meta?.name ?? `Surah ${surahNum}`}:${ayahNum}`
      );

      if (surahNum === surahRef.current && ayahsRef.current.some((a) => a.number === ayahNum)) {
        pendingLoopRef.current = null;
        setSelectedAyahNum(ayahNum);
        playAyahSequence(ayahNum, false);
        return;
      }
      pendingLoopRef.current = { surahNumber: surahNum, ayahNumber: ayahNum, loops: normalizedLoops };
      jumpToSurahAyah(surahNum, ayahNum);
    },
    [jumpToSurahAyah, language, logDrillToHistory, playAyahSequence, showToast]
  );

  useEffect(() => {
    const pending = pendingLoopRef.current;
    if (!pending) return;
    if (selectedSurah !== pending.surahNumber) return;
    if (!ayahs.some((a) => a.number === pending.ayahNumber)) return;
    pendingLoopRef.current = null;
    repeatCountRef.current = pending.loops;
    loopStartRef.current = pending.ayahNumber;
    loopEndRef.current = pending.ayahNumber;
    loopIterRef.current = 0;
    setSelectedAyahNum(pending.ayahNumber);
    playAyahSequence(pending.ayahNumber, false);
  }, [ayahs, playAyahSequence, selectedSurah]);

  const handleStartContinue = () => {
    setHasChosenStart(true);
    setStartModalOpen(false);
    if (khatamResumeTarget) {
      jumpToSurahAyah(khatamResumeTarget.surahNumber, khatamResumeTarget.ayahNumber, {
        page: khatamResumeTarget.mushafPage,
      });
      showToast(
        language === 'en'
          ? `Resumed at ${khatamResumeTarget.surahName} : ${khatamResumeTarget.ayahNumber}`
          : language === 'ar'
            ? `متابعة من ${khatamResumeTarget.surahName}: ${khatamResumeTarget.ayahNumber}`
            : `Melanjutkan di QS. ${khatamResumeTarget.surahName} : ${khatamResumeTarget.ayahNumber}`
      );
    } else {
      jumpToSurahAyah(1, 1, { page: 1 });
    }
  };

  const handleStartFresh = () => {
    setHasChosenStart(true);
    setStartModalOpen(false);
    jumpToSurahAyah(1, 1, { page: 1 });
    showToast(
      language === 'en'
        ? 'Started fresh at Al-Fatihah : 1'
        : language === 'ar'
          ? 'بدأت من سورة الفاتحة: ١'
          : 'Mulai baru dari QS. Al-Fatihah : 1'
    );
  };

  const handleStartRandom = () => {
    setHasChosenStart(true);
    setStartModalOpen(false);
    if (studioMode === 'mushaf') {
      const randPage = Math.floor(Math.random() * 604) + 1;
      setTab('tahsin');
      setGeminiFocusMap({});
      clearHighlights();
      setMushafPage(randPage);
      setMushafPageInput(String(randPage));
      showToast(
        language === 'en'
          ? `Random page: ${randPage}`
          : language === 'ar'
            ? `صفحة عشوائية: ${randPage}`
            : `Halaman acak: Hal ${randPage}`
      );
    } else {
      const randSurah = SURAHS[Math.floor(Math.random() * SURAHS.length)];
      const randAyah = Math.floor(Math.random() * randSurah.ayahCount) + 1;
      jumpToSurahAyah(randSurah.number, randAyah, { page: randSurah.startPage });
      showToast(
        language === 'en'
          ? `Random pick: ${randSurah.name} : ${randAyah}`
          : language === 'ar'
            ? `اختيار عشوائي: ${randSurah.name}: ${randAyah}`
            : `Bacaan acak: QS. ${randSurah.name} : ${randAyah}`
      );
    }
  };

  const openFullscreenView = useCallback(
    (kind?: 'page' | 'ayah') => {
      if (kind) {
        setFullscreenPopup(kind);
        return;
      }
      setFullscreenPopup(studioMode === 'mushaf' ? 'page' : 'ayah');
    },
    [studioMode]
  );

  // Keyboard shortcuts matching TafhimView
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
      if (e.key === 'Escape') {
        if (resumeData) setResumeData(null);
        else if (startModalOpen) setStartModalOpen(false);
        else if (historyOpen) setHistoryOpen(false);
        else if (configOpen) setConfigOpen(false);
        else if (navOpen) setNavOpen(false);
        else if (classicSheetOpen) setClassicSheetOpen(false);
        else if (fullscreenPopup) setFullscreenPopup(null);
        else if (isFullscreen) toggleFullscreen();
        return;
      }
      if (tab !== 'tahsin') return;
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        if (fullscreenPopup) setFullscreenPopup(null);
        else openFullscreenView();
      } else if (e.code === 'Space') {
        e.preventDefault();
        playReferenceAudio(slowQari);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (fullscreenPopup === 'page' || (fullscreenPopup === null && studioMode === 'mushaf')) {
          setMushafPage((p) => Math.min(604, p + 1));
        } else {
          goToAyahOffset(1);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (fullscreenPopup === 'page' || (fullscreenPopup === null && studioMode === 'mushaf')) {
          setMushafPage((p) => Math.max(1, p - 1));
        } else {
          goToAyahOffset(-1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [classicSheetOpen, configOpen, fullscreenPopup, goToAyahOffset, historyOpen, isFullscreen, navOpen, openFullscreenView, playReferenceAudio, resumeData, slowQari, startModalOpen, studioMode, tab, toggleFullscreen]);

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
        ? nabrState.mistakes.length + nabrState.skippedKeys.size
        : Object.keys(geminiFocusMap).length || countEngineFlags(engineResult);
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

  // Exact TafhimView visual theme tokens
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
  const measureClass =
    measureWidth === 'compact'
      ? 'max-w-2xl'
      : measureWidth === 'wide'
        ? 'max-w-5xl'
        : 'max-w-3xl';

  const isMushafMode = studioMode === 'mushaf';
  const activeDockSurahNum = isMushafMode
    ? (mushafFocusAyah?.surahNumber ?? selectedSurah)
    : selectedSurah;
  const activeDockSurahName = isMushafMode
    ? (mushafFocusAyah?.surahName ?? surahMeta.name)
    : surahMeta.name;
  const activeDockAyahNum = isMushafMode
    ? (mushafFocusAyah?.number ?? 1)
    : (currentAyah?.number ?? 1);
  const activeDockArabic = isMushafMode
    ? (activeEngine === 'gemini'
        ? mushafFullPageText
        : stripLeadingBismillah(
            mushafFocusAyah?.arabic ?? '',
            mushafFocusAyah?.surahNumber ?? 1,
            mushafFocusAyah?.number ?? 1
          ))
    : (currentAyah?.arabic ?? '');

  const progressPct = isMushafMode
    ? Math.min(100, Math.round((mushafPage / 604) * 100))
    : ayahs.length > 0
      ? Math.min(100, Math.round((selectedAyahNum / ayahs.length) * 100))
      : 0;
  const highlightActive =
    isLiveReciting ||
    followedKeys.size > 0 ||
    Boolean(activeFollowKey) ||
    Boolean(nabrState && (isMushafMode || nabrState.surahNumber === selectedSurah)) ||
    Boolean(tilawaState && (isMushafMode || tilawaState.surahNumber === selectedSurah)) ||
    Boolean(engineResult) ||
    Object.keys(geminiFocusMap).length > 0;
  const dailyTarget = khatamPlan ? (khatamPlan.totalPages / khatamPlan.targetDays).toFixed(1) : '20.1';
  const khatamPct = khatamPlan ? Math.min(100, (khatamPlan.completedPages / khatamPlan.totalPages) * 100) : 0;
  const arabicFontCls = ARABIC_SIZE_MAP[prefs.arabicSize].readerCls;
  const activeEngineLabel =
    activeEngine === 'nabr'
      ? 'Nabr Live (Pro)'
      : activeEngine === 'quranlab'
        ? 'TajweedFormer'
        : activeEngine === 'tilawa'
          ? 'Tilawa (Offline)'
          : 'AI Coach · Gemini';

  return (
    <div
      ref={rootRef}
      className={`min-h-screen transition-colors duration-200 ${canvasBgClass} ${
        isFullscreen ? 'fixed inset-0 z-50 overflow-y-auto' : '-mx-4 sm:-mx-6 lg:-mx-8 -mt-4 sm:-mt-6'
      }`}
    >
      {/* Minimal Single-Row Sticky Reader Header (Identical pattern to TafhimView) */}
      <header className={`sticky top-0 z-30 border-b backdrop-blur-md ${headerBgClass}`}>
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          {/* Start cluster: Menu + Surah + Ayah */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                setNavOpen(true);
                if (!configPinned) setConfigOpen(false);
              }}
              aria-label={c.navigator}
              title={c.navigator}
              className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setNavOpen(true)}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors min-w-0"
            >
              <span className="font-semibold text-sm truncate">
                {isMushafMode && mushafPageSurahs.length > 0
                  ? mushafPageSurahs.map((s) => s.name).join(' · ')
                  : surahMeta.name}
              </span>
              <span className="hidden sm:inline font-arabic text-base opacity-80 shrink-0">
                {isMushafMode && mushafPageSurahs[0]
                  ? mushafPageSurahs[0].arabicName
                  : surahMeta.arabicName}
              </span>
            </button>

            {tab === 'tahsin' && isMushafMode && (
              <button
                type="button"
                onClick={() => {
                  setNavTab('page');
                  setNavOpen(true);
                }}
                className="rounded-lg border border-black/10 dark:border-white/10 px-2 py-1 text-xs font-mono font-semibold hover:border-[#0F5132]/40 shrink-0 tabular-nums"
              >
                {c.pageLabel} {mushafPage}
              </button>
            )}

            {tab === 'tahsin' && !isMushafMode && ayahs.length > 0 && (
              <select
                aria-label="Ayah"
                value={selectedAyahNum}
                onChange={(e) => {
                  stopQariPlayback();
                  setSelectedAyahNum(Number(e.target.value));
                  clearHighlights();
                  setSubmitMsg(null);
                }}
                className="rounded-lg border border-black/10 dark:border-white/10 bg-transparent px-2 py-1 text-xs font-mono font-semibold"
              >
                {ayahs.map((a) => (
                  <option key={a.number} value={a.number} className="text-[#17211C]">
                    {a.number}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* End cluster: View switches + Fullscreen + Settings */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <div className="hidden sm:inline-flex items-center p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setTab('tahsin')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  tab === 'tahsin'
                    ? 'bg-white dark:bg-[#1A2420] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                    : mutedTextClass
                }`}
              >
                {c.tabTahsin}
              </button>
              <button
                type="button"
                onClick={() => setTab('khatam')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  tab === 'khatam'
                    ? 'bg-white dark:bg-[#1A2420] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                    : mutedTextClass
                }`}
              >
                {c.tabKhatam}
              </button>
            </div>

            {tab === 'tahsin' && (
              <div className="hidden md:inline-flex items-center p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] text-[11px] font-medium">
                {([
                  { id: 'focus' as StudioMode, label: c.mode1 },
                  { id: 'live' as StudioMode, label: c.mode7 },
                  { id: 'mushaf' as StudioMode, label: c.modeMushaf },
                ]).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectStudioMode(opt.id)}
                    className={`px-2 py-1 rounded-md transition-colors whitespace-nowrap ${
                      studioMode === opt.id
                        ? 'bg-white dark:bg-[#1A2420] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                        : mutedTextClass
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setStartModalOpen(true)}
              aria-label={c.startQuickBtn}
              title={c.startQuickBtn}
              className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <Compass className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setHistoryOpen(true);
                setConfigOpen(false);
                setNavOpen(false);
              }}
              aria-label={c.historyBtn}
              title={c.historyBtn}
              className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <History className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => openFullscreenView()}
              aria-label={c.fullscreen}
              title={`${c.fullscreen} (F)`}
              className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              {fullscreenPopup ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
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

        {/* Hairline Progress Bar */}
        {tab === 'tahsin' && (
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

      {/* Main Content Stage */}
      <div
        className={`mx-auto px-4 sm:px-8 pt-6 sm:pt-10 pb-40 ${
          tab === 'tahsin' ? (isMushafMode && measureWidth === 'compact' ? 'max-w-3xl' : measureClass) : 'max-w-5xl'
        }`}
      >
        {/* Mobile Tab Switch */}
        <div className="flex sm:hidden items-center justify-center gap-1 p-1 mb-3 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]">
          <button
            type="button"
            onClick={() => setTab('tahsin')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg ${
              tab === 'tahsin' ? 'bg-white dark:bg-[#1A2420] text-[#0F5132] dark:text-[#7BC49A] shadow-xs' : mutedTextClass
            }`}
          >
            {c.tabTahsin}
          </button>
          <button
            type="button"
            onClick={() => setTab('khatam')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg ${
              tab === 'khatam' ? 'bg-white dark:bg-[#1A2420] text-[#0F5132] dark:text-[#7BC49A] shadow-xs' : mutedTextClass
            }`}
          >
            {c.tabKhatam}
          </button>
        </div>

        {/* Compact Mobile Layout Switch (1 Ayat | 7 Ayat | Mushaf) */}
        {tab === 'tahsin' && (
          <div className="flex md:hidden items-center justify-center gap-1 p-1 mb-5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] text-[11px] font-medium">
            {([
              { id: 'focus' as StudioMode, label: c.mode1 },
              { id: 'live' as StudioMode, label: c.mode7 },
              { id: 'mushaf' as StudioMode, label: c.modeMushaf },
            ]).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => selectStudioMode(opt.id)}
                className={`flex-1 py-1.5 rounded-lg transition-colors ${
                  studioMode === opt.id
                    ? 'bg-white dark:bg-[#1A2420] text-[#0F5132] dark:text-[#7BC49A] shadow-xs font-semibold'
                    : mutedTextClass
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {tab === 'tahsin' ? (
          isMushafMode ? (
            /* Authentic 604-Page Madinah Mushaf Reading Stage */
            <div className="space-y-5">
              {/* Compact Mushaf Page Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={mushafPage <= 1}
                    onClick={() => setMushafPage((p) => Math.max(1, p - 1))}
                    aria-label={c.prevPage}
                    className={`p-2 rounded-lg border ${dividerClass} hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-35`}
                  >
                    <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                  </button>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const n = Math.min(604, Math.max(1, Number(mushafPageInput) || 1));
                      setMushafPage(n);
                      setMushafPageInput(String(n));
                    }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <span className={mutedTextClass}>{c.pageLabel}</span>
                    <input
                      type="number"
                      min={1}
                      max={604}
                      value={mushafPageInput}
                      onChange={(e) => setMushafPageInput(e.target.value)}
                      aria-label={c.tabPage}
                      className={`w-16 rounded-lg border ${dividerClass} bg-transparent px-2 py-1 text-center font-mono tabular-nums font-semibold`}
                    />
                    <span className={`font-mono ${mutedTextClass}`}>/ 604</span>
                  </form>
                  <button
                    type="button"
                    disabled={mushafPage >= 604}
                    onClick={() => setMushafPage((p) => Math.min(604, p + 1))}
                    aria-label={c.nextPage}
                    className={`p-2 rounded-lg border ${dividerClass} hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-35`}
                  >
                    <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <select
                    aria-label="Juz"
                    value={mushafCurrentJuz}
                    onChange={(e) => setMushafPage(JUZ_START_PAGES[Number(e.target.value) - 1] ?? 1)}
                    className={`rounded-lg border ${dividerClass} bg-transparent px-2.5 py-1.5 font-medium`}
                  >
                    {JUZ_START_PAGES.map((pg, idx) => (
                      <option key={idx + 1} value={idx + 1} className="text-[#17211C] bg-white">
                        {c.juzLabel(idx + 1)} · {pg}
                      </option>
                    ))}
                  </select>
                  {highlightActive && (
                    <button
                      type="button"
                      onClick={clearHighlights}
                      title={c.resetHighlight}
                      aria-label={c.resetHighlight}
                      className={`p-1.5 rounded-lg border ${dividerClass} ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openFullscreenView('page')}
                    title={c.popupPageBtn}
                    aria-label={c.popupPageBtn}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border ${dividerClass} text-[11px] font-medium hover:border-[#0F5132]/40 hover:text-[#0F5132] dark:hover:text-[#8AD1A8] transition-colors`}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{c.popupPageBtn}</span>
                  </button>
                  <span className={`hidden sm:inline text-[11px] ${mutedTextClass}`}>
                    {mushafSource === 'online'
                      ? c.sourceOnline
                      : mushafSource === 'cache'
                        ? c.sourceCache
                        : c.sourceOffline}
                  </span>
                </div>
              </div>

              {/* Live Highlight Mark Legend (Shown When Reciting / Highlighted) */}
              {highlightActive && <WordHighlightLegend language={language} className={mutedTextClass} />}

              {/* Framed Madinah Mushaf Sheet */}
              <article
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
                className={`rounded-2xl border p-1.5 sm:p-2 shadow-sm transition-colors ${
                  isSepia
                    ? 'border-[#D8CBB0] bg-[#F5EEDD]'
                    : isClean
                      ? 'border-[#DCE3DD] bg-[#FFFEFC]'
                      : 'border-[#D6CFC0] dark:border-[#27352E] bg-[#FFFEFA] dark:bg-[#111815]'
                }`}
              >
                <div
                  className={`rounded-xl border px-4 sm:px-8 md:px-10 py-5 sm:py-7 min-h-[520px] flex flex-col justify-between ${
                    isSepia
                      ? 'border-[#C9BA9B]/75'
                      : isClean
                        ? 'border-[#E6ECE7]'
                        : 'border-[#DFD8C8]/80 dark:border-[#223029]'
                  }`}
                >
                  {/* Mushaf Running Top Header */}
                  <div
                    className={`flex items-center justify-between gap-3 pb-3 mb-4 border-b text-[11px] sm:text-xs ${
                      isSepia
                        ? 'border-[#D8CBB0] text-[#5C4E3C]'
                        : isClean
                          ? 'border-[#ECEFEC] text-[#4E5E56]'
                          : 'border-[#E5DFD0] dark:border-[#1F2C26] text-[#5A6760] dark:text-[#96A89E]'
                    }`}
                  >
                    <span className="font-medium truncate">
                      {mushafPageSurahs.map((s) => s.name).join(' · ') || surahMeta.name}
                    </span>
                    <span className="font-arabic text-base text-[#0F5132] dark:text-[#8AD1A8] shrink-0">
                      {c.juzLabel(mushafCurrentJuz)}
                    </span>
                  </div>

                  {/* Mushaf Body: Continuous Justified Flowing Arabic Lines */}
                  {mushafLoading ? (
                    <div className={`py-28 flex items-center justify-center gap-2 text-sm ${mutedTextClass}`}>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{c.mushafLoading(mushafPage)}</span>
                    </div>
                  ) : (
                    <div dir="rtl" className="flex-1">
                      <div
                        className={`font-arabic ${arabicFontCls} text-justify leading-[2.75] sm:leading-[2.9]`}
                      >
                        {mushafAyahs.map((a, idx) => {
                          const startsSurah =
                            idx === 0 || mushafAyahs[idx - 1].surahNumber !== a.surahNumber;
                          const isNewSurahStart = a.number === 1;
                          const showBismillah = isNewSurahStart && a.surahNumber !== 1 && a.surahNumber !== 9;
                          const sMeta = SURAHS.find((s) => s.number === a.surahNumber);
                          const cleanArabic = stripLeadingBismillah(a.arabic, a.surahNumber, a.number);
                          const words = cleanArabic.split(/\s+/).filter(Boolean);
                          const wordOrdinals = buildQuranWordOrdinals(words);
                          const isFocusedAyah =
                            mushafFocusAyah?.surahNumber === a.surahNumber &&
                            mushafFocusAyah?.number === a.number;

                          return (
                            <React.Fragment key={`${a.surahNumber}-${a.number}`}>
                              {startsSurah && isNewSurahStart && (
                                <div className="block w-full my-4 space-y-2.5 text-center select-none">
                                  <div
                                    className={`py-2 px-4 rounded-xl border flex items-center justify-between gap-3 ${
                                      isSepia
                                        ? 'border-[#C9BA9B] bg-[#ECE2CC]/70 text-[#2B241A]'
                                        : 'border-[#0F5132]/25 dark:border-[#7BC49A]/25 bg-[#0F5132]/[0.06] dark:bg-[#7BC49A]/[0.08] text-[#0F5132] dark:text-[#8AD1A8]'
                                    }`}
                                  >
                                    <span className="font-sans text-[10px] opacity-70 tabular-nums shrink-0">
                                      {sMeta?.revelationType ?? ''}
                                    </span>
                                    <span className="font-arabic text-2xl sm:text-3xl leading-none">
                                      سُورَةُ {a.surahArabicName || a.surahName}
                                    </span>
                                    <span className="font-sans text-[10px] opacity-70 tabular-nums shrink-0">
                                      {sMeta?.ayahCount ?? ''} ayat
                                    </span>
                                  </div>
                                  {showBismillah && (
                                    <p className="font-arabic text-2xl sm:text-3xl text-[#17211C] dark:text-[#E8EEE9] leading-[2]">
                                      {BISMILLAH_TEXT}
                                    </p>
                                  )}
                                </div>
                              )}

                              <span
                                className={
                                  isFocusedAyah && activeEngine !== 'gemini'
                                    ? 'rounded-lg bg-[#0F5132]/[0.045] dark:bg-[#7BC49A]/[0.07] box-decoration-clone'
                                    : ''
                                }
                              >
                                {words.map((word, wIdx) => {
                                  if (isStandaloneWaqfToken(word)) {
                                    const { waqfs } = splitWordAndWaqf(word);
                                    return (
                                      <WaqfBadges
                                        key={`${a.surahNumber}:${a.number}:wq:${wIdx}`}
                                        waqfs={waqfs}
                                        language={language}
                                      />
                                    );
                                  }
                                  const { base: cleanWord, waqfs: trailingWaqfs } = splitWordAndWaqf(word);
                                  if (!cleanWord) {
                                    return (
                                      <WaqfBadges
                                        key={`${a.surahNumber}:${a.number}:wq:${wIdx}`}
                                        waqfs={trailingWaqfs}
                                        language={language}
                                      />
                                    );
                                  }
                                  const wordKey = `${a.surahNumber}:${a.number}:${wIdx}`;
                                  const hl = getWordHighlightStatus({
                                    surahNumber: a.surahNumber,
                                    ayahNumber: a.number,
                                    wordIndex: wordOrdinals[wIdx] ?? -1,
                                    engineResult,
                                    engineRef,
                                    nabrState,
                                    tilawaState,
                                  });
                                  const normWord = normalizeArabicMatch(cleanWord);
                                  const geminiTip =
                                    activeEngine === 'gemini' &&
                                    normWord &&
                                    geminiFocusRef?.surahNumber === a.surahNumber &&
                                    geminiFocusRef?.ayahNumber === a.number
                                      ? geminiFocusMap[normWord]
                                      : undefined;
                                  const isActiveFollow = activeFollowKey === wordKey;
                                  const isFollowed = followedKeys.has(wordKey);

                                  let effectiveStatus: MushafWordHighlight = hl.status;
                                  if (geminiTip && hl.status === 'none') {
                                    effectiveStatus = 'review';
                                  } else if (hl.status === 'none' && isActiveFollow) {
                                    effectiveStatus = 'pending';
                                  } else if (hl.status === 'none' && isFollowed) {
                                    effectiveStatus = 'confirmed';
                                  }

                                  const tajwidRule =
                                    showTajwid && effectiveStatus === 'none'
                                      ? highlightTajwidWords(cleanWord)[0]?.rule
                                      : 'normal';

                                  return (
                                    <React.Fragment key={wordKey}>
                                      <button
                                        ref={(el) => {
                                          wordElRefs.current[wordKey] = el;
                                        }}
                                        type="button"
                                        title={geminiTip || hl.reason || `${a.surahName}:${a.number}`}
                                        onClick={() => {
                                          setMushafFocusRef({
                                            surahNumber: a.surahNumber,
                                            ayahNumber: a.number,
                                          });
                                          followAyahRef.current = {
                                            surahNumber: a.surahNumber,
                                            ayahNumber: a.number,
                                          };
                                          followWordCursorRef.current = -1;
                                          speakWord(cleanWord);
                                        }}
                                        className="inline p-0 m-0 bg-transparent border-0 align-baseline cursor-pointer"
                                      >
                                        <mark
                                          className={`${
                                            effectiveStatus === 'none' && !hl.active ? 'bg-transparent text-inherit ' : ''
                                          }rounded-md px-0.5 transition-all duration-150 ${
                                            HIGHLIGHT_CLASS[effectiveStatus]
                                          } ${hl.active ? 'nabr-active-word' : ''} ${
                                            tajwidRule && tajwidRule !== 'normal' ? `tajwid-${tajwidRule}` : ''
                                          }`}
                                        >
                                          {cleanWord}
                                        </mark>
                                      </button>
                                      {trailingWaqfs.length > 0 && (
                                        <WaqfBadges waqfs={trailingWaqfs} language={language} />
                                      )}{' '}
                                    </React.Fragment>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMushafFocusRef({
                                      surahNumber: a.surahNumber,
                                      ayahNumber: a.number,
                                    });
                                    followAyahRef.current = {
                                      surahNumber: a.surahNumber,
                                      ayahNumber: a.number,
                                    };
                                    followWordCursorRef.current = -1;
                                  }}
                                  title={`${a.surahName}:${a.number}`}
                                  aria-label={`${a.surahName} ${c.ayahSingle(a.number)}`}
                                  className={`inline font-arabic text-xl sm:text-2xl mx-1 select-none rounded-full px-1 transition-colors ${
                                    isFocusedAyah
                                      ? 'text-[#0F5132] dark:text-[#8AD1A8] ring-1 ring-[#0F5132]/40 dark:ring-[#7BC49A]/40'
                                      : 'text-[#A67C35] dark:text-[#DFC27D] hover:text-[#0F5132]'
                                  }`}
                                >
                                  {formatAyahMarker(a.number)}
                                </button>{' '}
                              </span>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Mushaf Running Bottom Footer */}
                  <div
                    className={`pt-4 mt-6 border-t flex items-center justify-between gap-2 text-[11px] ${
                      isSepia
                        ? 'border-[#D8CBB0] text-[#6D604E]'
                        : isClean
                          ? 'border-[#ECEFEC] text-[#5E6E66]'
                          : 'border-[#E5DFD0] dark:border-[#1F2C26] text-[#5E6E66] dark:text-[#8FA097]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={mushafPage <= 1}
                      onClick={() => setMushafPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 hover:text-[#0F5132] disabled:opacity-35"
                    >
                      <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
                      <span className="hidden sm:inline">{c.prevPage}</span>
                    </button>

                    <div className="flex items-center gap-2 select-none">
                      <span className="font-arabic text-lg text-[#A67C35] dark:text-[#DFC27D] leading-none">
                        {toArabicDigits(mushafPage)}
                      </span>
                      <span className="font-mono tabular-nums opacity-70">
                        ({mushafPage} / 604)
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={mushafPage >= 604}
                      onClick={() => setMushafPage((p) => Math.min(604, p + 1))}
                      className="inline-flex items-center gap-1 hover:text-[#0F5132] disabled:opacity-35"
                    >
                      <span className="hidden sm:inline">{c.nextPage}</span>
                      <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                    </button>
                  </div>
                </div>
              </article>

              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
                <p className={mutedTextClass}>
                  {c.mushafTapHint}
                  {mushafFocusAyah ? ` · ${mushafFocusAyah.surahName}:${mushafFocusAyah.number}` : ''}
                </p>
                {mushafFocusAyah && (
                  <button
                    type="button"
                    onClick={() => openFullscreenView('ayah')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#0F5132]/25 dark:border-[#7BC49A]/25 text-[#0F5132] dark:text-[#8AD1A8] font-medium hover:bg-[#E8F1EC]/70 dark:hover:bg-[#173024]/70 transition-colors"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>{c.popupAyahBtn}</span>
                  </button>
                )}
              </div>

              {/* Compact Interactive Tajwid Legend */}
              {showTajwid && (
                <div className={`flex flex-wrap justify-center gap-1.5 pt-1 text-[11px] ${mutedTextClass}`}>
                  {TAJWID_LEGEND.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setTajwidGuideRule(item.key);
                        setTajwidGuideOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-transparent hover:border-black/10 dark:hover:border-white/10 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <span className={`w-2 h-2 rounded-full ${item.colorClass}`} />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {/* Centered Archival Surah Opening (Matches TafhimView) */}
              <div className={`text-center pb-6 border-b ${dividerClass} space-y-2`}>
                <p className="font-arabic text-3xl sm:text-4xl text-[#0F5132] dark:text-[#8AD1A8]">
                  {surahMeta.arabicName}
                </p>
                <h1 className="text-lg sm:text-xl font-semibold tracking-tight">
                  {surahMeta.number}. {surahMeta.name}
                </h1>
                <p className={`text-xs ${mutedTextClass}`}>
                  {studioMode === 'live' && visibleAyahs.length > 1
                    ? c.ayahRange(
                        visibleAyahs[0]?.number ?? 1,
                        visibleAyahs[visibleAyahs.length - 1]?.number ?? 1
                      )
                    : c.ayahSingle(selectedAyahNum)}{' '}
                  · {activeEngineLabel}
                </p>
              </div>

              {/* Quiet Navigation & Ayah Utility Bar */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => goToAyahOffset(-1)}
                  disabled={selectedAyahNum <= (ayahs[0]?.number ?? 1)}
                  aria-label={c.prevAyah}
                  className={`p-1.5 rounded-lg border ${dividerClass} hover:border-[#0F5132]/40 disabled:opacity-35`}
                >
                  <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                </button>
                <span className={`px-1 ${mutedTextClass}`}>{c.tapWordHint}</span>
                <button
                  type="button"
                  onClick={() => goToAyahOffset(1)}
                  disabled={selectedAyahNum >= (ayahs[ayahs.length - 1]?.number ?? 1)}
                  aria-label={c.nextAyah}
                  className={`p-1.5 rounded-lg border ${dividerClass} hover:border-[#0F5132]/40 disabled:opacity-35`}
                >
                  <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                {highlightActive && (
                  <button
                    type="button"
                    onClick={clearHighlights}
                    title={c.resetHighlight}
                    aria-label={c.resetHighlight}
                    className={`p-1.5 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                {currentAyah && (() => {
                  const isBm = bookmarks.some(
                    (b) => b.id === `bm_${surahMeta.number}_${currentAyah.number}`
                  );
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          toggleBookmark(surahMeta.number, surahMeta.name, currentAyah.number)
                        }
                        aria-label="Bookmark"
                        className={`p-1.5 rounded-lg transition-colors ${
                          isBm
                            ? 'text-[#0F5132] dark:text-[#8AD1A8] bg-[#E8F1EC] dark:bg-[#173024]'
                            : `${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`
                        }`}
                      >
                        {isBm ? (
                          <BookmarkCheck className="w-4 h-4" />
                        ) : (
                          <Bookmark className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openFullscreenView('ayah')}
                        title={c.popupAyahBtn}
                        aria-label={c.popupAyahBtn}
                        className={`p-1.5 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#0F5132] dark:hover:text-[#8AD1A8]`}
                      >
                        <Maximize2 className="w-4 h-4" />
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
                        aria-label="Share"
                        className={`p-1.5 rounded-lg ${mutedTextClass} hover:bg-black/5 dark:hover:bg-white/5`}
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>

            {showWbw && wbwLoading && (
              <p className="text-[11px] text-[#0F5132] dark:text-[#7BC49A] text-center">
                Memuat terjemahan per kata…
              </p>
            )}

            {/* Compact Live Highlight Mark Legend */}
            {highlightActive && <WordHighlightLegend language={language} className={mutedTextClass} />}

            {/* Open, Serene Interactive Arabic Reading Stage with <mark> Auto-Follow Highlights */}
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
                goToAyahOffset(dx > 0 ? 1 : -1);
              }}
              className={`font-arabic ${arabicFontCls} ${
                showWbw ? 'leading-[1.9]' : 'leading-[2.5]'
              } flex flex-wrap justify-center gap-x-3 gap-y-5 py-6`}
            >
              {visibleAyahs.map((ayah) => {
                const wbwWords = showWbw ? wbwMap[ayah.number] : undefined;
                const words = ayah.arabic.split(/\s+/).filter(Boolean);
                const wordOrdinals = buildQuranWordOrdinals(words);
                const isActivePlaying = playingQari && ayah.number === selectedAyahNum;
                return (
                  <React.Fragment key={ayah.number}>
                    {words.map((word, wIdx) => {
                      if (isStandaloneWaqfToken(word)) {
                        const { waqfs } = splitWordAndWaqf(word);
                        return (
                          <span
                            key={`${ayah.number}-wq-${wIdx}`}
                            className="inline-flex items-center self-center"
                          >
                            <WaqfBadges waqfs={waqfs} language={language} />
                          </span>
                        );
                      }
                      const { base: cleanWord, waqfs: trailingWaqfs } = splitWordAndWaqf(word);
                      if (!cleanWord) {
                        return (
                          <span
                            key={`${ayah.number}-wq-${wIdx}`}
                            className="inline-flex items-center self-center"
                          >
                            <WaqfBadges waqfs={trailingWaqfs} language={language} />
                          </span>
                        );
                      }
                      const wordKey = `${selectedSurah}:${ayah.number}:${wIdx}`;
                      const wbwItem = wbwWords?.[wIdx];
                      const hl = getWordHighlightStatus({
                        surahNumber: selectedSurah,
                        ayahNumber: ayah.number,
                        wordIndex: wordOrdinals[wIdx] ?? -1,
                        engineResult,
                        engineRef,
                        nabrState,
                        tilawaState,
                      });
                      const normWord = normalizeArabicMatch(cleanWord);
                      const geminiTip =
                        activeEngine === 'gemini' &&
                        normWord &&
                        geminiFocusRef?.surahNumber === selectedSurah &&
                        geminiFocusRef?.ayahNumber === ayah.number
                          ? geminiFocusMap[normWord]
                          : undefined;
                      const isActiveFollow = activeFollowKey === wordKey;
                      const isFollowed = followedKeys.has(wordKey);

                      let effectiveStatus: MushafWordHighlight = hl.status;
                      if (geminiTip && hl.status === 'none') {
                        effectiveStatus = 'review';
                      } else if (hl.status === 'none' && isActiveFollow) {
                        effectiveStatus = 'pending';
                      } else if (hl.status === 'none' && isFollowed) {
                        effectiveStatus = 'confirmed';
                      }

                      const tajwidRule =
                        showTajwid && effectiveStatus === 'none'
                          ? highlightTajwidWords(cleanWord)[0]?.rule
                          : 'normal';

                      return (
                        <React.Fragment key={`${ayah.number}-${wIdx}`}>
                          <button
                            ref={(el) => {
                              wordElRefs.current[wordKey] = el;
                            }}
                            type="button"
                            title={geminiTip || wbwItem?.translation || hl.reason}
                            onClick={() => speakWord(cleanWord, wbwItem?.audioUrl)}
                            className={`${
                              showWbw && wbwItem
                                ? `flex flex-col items-center px-2.5 py-1.5 border ${dividerClass}`
                                : 'px-1.5 py-0.5'
                            } rounded-xl transition-all duration-200 cursor-pointer ${
                              isActivePlaying && effectiveStatus === 'none'
                                ? 'bg-[#E8F1EC]/75 dark:bg-[#173024]/75 text-[#0F5132] dark:text-[#B9E2CB]'
                                : ''
                            }`}
                          >
                            <mark
                              className={`${
                                effectiveStatus === 'none' && !hl.active ? 'bg-transparent text-inherit ' : ''
                              }rounded-lg px-1.5 py-0.5 transition-all duration-200 inline-block ${
                                HIGHLIGHT_CLASS[effectiveStatus]
                              } ${hl.active ? 'nabr-active-word' : ''} ${
                                tajwidRule && tajwidRule !== 'normal' ? `tajwid-${tajwidRule}` : ''
                              }`}
                            >
                              {cleanWord}
                            </mark>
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
                                  <span className={`block font-normal line-clamp-2 ${mutedTextClass}`}>
                                    {wbwItem.translation}
                                  </span>
                                )}
                              </span>
                            )}
                          </button>
                          {trailingWaqfs.length > 0 && (
                            <span className="inline-flex items-center self-center">
                              <WaqfBadges waqfs={trailingWaqfs} language={language} />
                            </span>
                          )}
                        </React.Fragment>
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

            {/* Translation & Transliteration */}
            {currentAyah && (prefs.showLatin || prefs.showTranslation) && (
              <div className={`pt-5 border-t ${dividerClass} text-center space-y-2 max-w-2xl mx-auto`}>
                {prefs.showLatin && (
                  <p className="text-sm italic text-[#0F5132] dark:text-[#8AD1A8]">
                    {currentAyah.latin}
                  </p>
                )}
                {prefs.showTranslation && (
                  <p className="text-sm sm:text-base opacity-85 leading-relaxed">
                    {currentAyah.translation}
                  </p>
                )}
              </div>
            )}

            {/* Compact Interactive Tajwid Legend */}
            {showTajwid && (
              <div className={`flex flex-wrap justify-center gap-1.5 pt-2 text-[11px] ${mutedTextClass}`}>
                {TAJWID_LEGEND.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setTajwidGuideRule(item.key);
                      setTajwidGuideOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-transparent hover:border-black/10 dark:hover:border-white/10 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
                  >
                    <span className={`w-2 h-2 rounded-full ${item.colorClass}`} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Quiet Secondary Strip: Practice Words, History & Teacher Queue */}
            <div className={`pt-8 border-t ${dividerClass} grid sm:grid-cols-2 lg:grid-cols-3 gap-6 text-xs`}>
              {/* Focus Practice Words */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm">{c.practiceLogTitle}</h3>
                  {mistakeLog.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMistakeLog([]);
                        saveMistakeLog([]);
                      }}
                      className={`inline-flex items-center gap-1 text-[11px] hover:text-rose-600 ${mutedTextClass}`}
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{c.clearLog}</span>
                    </button>
                  )}
                </div>
                {mistakeLog.length === 0 ? (
                  <p className={`leading-relaxed ${mutedTextClass}`}>{c.practiceLogEmpty}</p>
                ) : (
                  <div className={`divide-y ${dividerClass} max-h-48 overflow-y-auto`}>
                    {mistakeLog.slice(0, 8).map((mk) => (
                      <div key={mk.id} className="w-full py-2 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => jumpToSurahAyah(mk.surahNumber, mk.ayahNumber)}
                          className="min-w-0 flex-1 text-start hover:opacity-80"
                        >
                          <p className="font-semibold truncate flex items-center gap-1.5">
                            <span>{mk.surahName}:{mk.ayahNumber}</span>
                            {mk.source && (
                              <span className={`text-[10px] font-normal ${mutedTextClass}`}>
                                · {mk.source === 'quranlab' ? 'TajweedFormer' : mk.source === 'nabr' ? 'Nabr' : mk.source === 'drill' ? 'Drill' : 'Coach'}
                              </span>
                            )}
                          </p>
                          <p className={`text-[11px] line-clamp-1 ${mutedTextClass}`}>{mk.tip}</p>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <span dir="rtl" className="font-arabic text-lg text-[#0F5132] dark:text-[#8AD1A8]">
                            {mk.word}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startQariLoopDrill(mk.surahNumber, mk.ayahNumber, 3);
                            }}
                            title={language === 'en' ? 'Loop Qari 3×' : language === 'ar' ? 'تكرار القارئ 3×' : 'Ulang Qari 3×'}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3DD] dark:border-[#24302A] px-2 py-1 text-[10px] font-semibold text-[#0F5132] dark:text-[#8AD1A8] hover:bg-[#E8F1EC] dark:hover:bg-[#173024] transition-colors"
                          >
                            <Repeat className="w-3 h-3" />
                            <span>3×</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Session History */}
              <div className="space-y-2.5">
                <h3 className="font-semibold text-sm">{c.historyTitle}</h3>
                {tahsinLogs.length === 0 ? (
                  <p className={`leading-relaxed ${mutedTextClass}`}>{c.historyEmpty}</p>
                ) : (
                  <div className={`divide-y ${dividerClass} max-h-48 overflow-y-auto`}>
                    {tahsinLogs.slice(0, 5).map((log) => (
                      <button
                        key={log.id}
                        type="button"
                        onClick={() => jumpToSurahAyah(log.surahNumber, log.ayahNumber)}
                        className="w-full py-2 text-start hover:opacity-80"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">
                            {log.surahName}:{log.ayahNumber}
                          </span>
                          <span className="font-mono font-semibold text-[#0F5132] dark:text-[#7BC49A] tabular-nums">
                            {log.overallScore}/100
                          </span>
                        </div>
                        <p className={`text-[11px] line-clamp-1 ${mutedTextClass}`}>{log.summary}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Teacher Queue */}
              <form onSubmit={handleSubmitToTeacher} className="space-y-2.5 sm:col-span-2 lg:col-span-1">
                <h3 className="font-semibold text-sm">{c.sendQueueTitle}</h3>
                {submitClassOptions.length === 0 ? (
                  <p className={`leading-relaxed ${mutedTextClass}`}>{c.sendQueueEmpty}</p>
                ) : (
                  <>
                    <select
                      value={targetClassId}
                      onChange={(e) => setTargetClassId(e.target.value)}
                      className={`w-full rounded-lg border ${dividerClass} bg-transparent px-3 py-1.5 text-xs`}
                    >
                      {submitClassOptions.map((cl) => (
                        <option key={cl.classId} value={cl.classId} className="text-[#17211C]">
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
                      className={`w-full rounded-lg border ${dividerClass} bg-transparent px-3 py-1.5 text-xs`}
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F5132] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B3E26] disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submitting ? c.sending : c.sendQueueBtn}</span>
                    </button>
                  </>
                )}
                {submitMsg && (
                  <p
                    className={`text-[11px] flex items-center gap-1.5 ${
                      submitMsg.ok
                        ? 'text-[#0F5132] dark:text-[#7BC49A]'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {submitMsg.ok && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    <span>{submitMsg.text}</span>
                  </p>
                )}
              </form>
            </div>
            </div>
          )
        ) : (
          /* Setor Khatam 30 Juz Tab */
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div className={`rounded-3xl border ${dividerClass} bg-white dark:bg-[#131A17] p-6 space-y-5`}>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold">{c.khatamTitle}</h2>
                    <p className={`text-xs mt-0.5 ${mutedTextClass}`}>
                      {khatamPlan ? c.khatamActive(khatamPlan.targetDays, dailyTarget) : c.khatamEmpty}
                    </p>
                  </div>
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                    {khatamPct.toFixed(0)}%
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all"
                    style={{ width: `${khatamPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={targetDaysInput}
                    onChange={(e) => setTargetDaysInput(Number(e.target.value))}
                    className={`w-24 rounded-xl border ${dividerClass} bg-transparent px-3 py-2 text-sm font-mono tabular-nums`}
                  />
                  <span className={`text-xs ${mutedTextClass}`}>{c.daysUnit}</span>
                  <button
                    type="button"
                    onClick={() => saveKhatamPlan(targetDaysInput)}
                    className={`px-4 py-2 rounded-xl border ${dividerClass} text-sm font-medium hover:bg-black/5 dark:hover:bg-white/5`}
                  >
                    {c.saveTarget}
                  </button>
                </div>
              </div>

              <form
                onSubmit={handleLogSubmit}
                className={`rounded-3xl border ${dividerClass} bg-white dark:bg-[#131A17] p-6 space-y-4`}
              >
                <h3 className="text-base font-semibold">{c.logTitle}</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className={`block text-xs mb-1 ${mutedTextClass}`}>{c.labelSurah}</label>
                    <select
                      value={logSurah}
                      onChange={(e) => setLogSurah(Number(e.target.value))}
                      className={`w-full rounded-xl border ${dividerClass} bg-transparent px-3 py-2 text-sm`}
                    >
                      {SURAHS.map((s) => (
                        <option key={s.number} value={s.number} className="text-[#17211C]">
                          {s.number}. {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={`block text-xs mb-1 ${mutedTextClass}`}>{c.labelPages}</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="60"
                      value={pagesRead}
                      onChange={(e) => setPagesRead(Number(e.target.value))}
                      className={`w-full rounded-xl border ${dividerClass} bg-transparent px-3 py-2 text-sm font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs mb-1 ${mutedTextClass}`}>{c.labelFrom}</label>
                    <input
                      type="number"
                      min={1}
                      value={fromAyah}
                      onChange={(e) => setFromAyah(Number(e.target.value))}
                      className={`w-full rounded-xl border ${dividerClass} bg-transparent px-3 py-2 text-sm font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs mb-1 ${mutedTextClass}`}>{c.labelTo}</label>
                    <input
                      type="number"
                      min={fromAyah}
                      value={toAyah}
                      onChange={(e) => setToAyah(Number(e.target.value))}
                      className={`w-full rounded-xl border ${dividerClass} bg-transparent px-3 py-2 text-sm font-mono tabular-nums`}
                    />
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={300}
                  value={logNote}
                  onChange={(e) => setLogNote(e.target.value)}
                  placeholder={c.logNotePlaceholder}
                  className={`w-full rounded-xl border ${dividerClass} bg-transparent px-3.5 py-2 text-sm`}
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] transition-colors"
                >
                  {c.saveLog}
                </button>
              </form>
            </div>

            <div className={`lg:col-span-5 rounded-3xl border ${dividerClass} bg-white dark:bg-[#131A17] p-6 space-y-4`}>
              <h3 className="text-base font-semibold">{c.logHistoryTitle}</h3>
              {tadarusLogs.length === 0 ? (
                <p className={`text-sm ${mutedTextClass}`}>{c.logHistoryEmpty}</p>
              ) : (
                <div className={`divide-y ${dividerClass}`}>
                  {tadarusLogs.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => jumpToSurahAyah(l.surahNumber, l.fromAyah)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-sm text-start hover:bg-black/[0.02] dark:hover:bg-white/[0.03] rounded-lg px-1.5 -mx-1.5 transition-colors"
                    >
                      <div>
                        <p className="font-semibold">
                          QS. {l.surahName} : {l.fromAyah}–{l.toAyah}
                        </p>
                        <p className={`text-xs tabular-nums ${mutedTextClass}`}>
                          {l.dateKey} · Juz {l.juz}
                          {l.note ? ` · ${l.note}` : ''}
                        </p>
                      </div>
                      <span className="font-mono text-xs text-[#0F5132] dark:text-[#7BC49A] tabular-nums shrink-0">
                        +{l.pagesRead} {c.pageUnit}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-12">
              <ReadingStatsCard />
            </div>
          </div>
        )}
      </div>

      {/* Floating Bottom Microphone Dock (Single Unified Experience Across All Engines) */}
      {tab === 'tahsin' && (isMushafMode ? mushafAyahs.length > 0 : Boolean(currentAyah)) && (
        activeEngine === 'gemini' ? (
          <>
            {geminiReviewBanner && !resumeData && !isLiveReciting && (
              <div
                className={`fixed left-1/2 -translate-x-1/2 w-[min(92vw,32rem)] rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-md shadow-xl px-3.5 py-2.5 text-xs ${
                  fullscreenPopup ? 'bottom-22 z-[55]' : 'bottom-38 lg:bottom-24 z-30'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F5132] dark:text-[#8AD1A8] truncate">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {language === 'en'
                        ? `AI Tutor Review · Gemini · ${geminiReviewBanner.badgeText}`
                        : language === 'ar'
                          ? `مراجعة المعلّم الذكي · Gemini · ${geminiReviewBanner.badgeText}`
                          : `Ulasan Ustadz AI · Gemini · ${geminiReviewBanner.badgeText}`}
                    </span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startQariLoopDrill(geminiReviewBanner.surahNumber, geminiReviewBanner.ayahNumber, 3)}
                      title={language === 'en' ? 'Loop Qari 3×' : language === 'ar' ? 'تكرار القارئ 3×' : 'Ulang Qari 3×'}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[10px] font-semibold text-[#0F5132] dark:text-[#8AD1A8]"
                    >
                      <Repeat className="w-3 h-3" />
                      <span>3×</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGeminiReviewBanner(null)}
                      aria-label={c.close}
                      className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#4F5E56] dark:text-[#9FB0A7]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-[#17211C] dark:text-[#EEF2EE] leading-relaxed">
                  {geminiReviewBanner.summary}
                </p>
                {geminiReviewBanner.practiceTip && (
                  <p className="text-[11px] font-medium text-[#0F5132] dark:text-[#8AD1A8] mt-0.5">
                    {geminiReviewBanner.practiceTip}
                  </p>
                )}
              </div>
            )}
            <GeminiTahsinCoach
              variant="floating"
              elevated={Boolean(fullscreenPopup)}
              surahNumber={activeDockSurahNum}
              surahName={isMushafMode ? `${c.pageLabel} ${mushafPage} · ${activeDockSurahName}` : activeDockSurahName}
              ayahNumber={activeDockAyahNum}
              arabicText={activeDockArabic}
              language={language}
              liveModeOverride={geminiLiveMode}
              onLiveModeChange={setGeminiLiveMode}
              engineLabel="AI Coach · Gemini"
              onPlayWord={(word) => speakWord(word)}
              onPlayQari={playReferenceAudio}
              playingQari={playingQari}
              slowQari={slowQari}
              onRecordingChange={(rec, dur) => {
                setIsLiveReciting(rec);
                if (rec) {
                  setGeminiReviewBanner(null);
                  resetAutoFollow();
                } else {
                  setLastDurationSec(dur);
                  setFullscreenPopup(null);
                }
              }}
              onMicActivate={() => {
                if (!fullscreenPopup) {
                  openFullscreenView();
                }
              }}
              onLiveFollow={(text, source) => handleLiveFollow(text, source)}
              onSessionResume={handleGeminiSessionResume}
              onFeedback={handleGeminiFeedback}
            />
          </>
        ) : (
          <>
            {/* Engine panels stay mounted while hidden so live mic sessions, highlights,
                and auto-follow run directly on the Mushaf without opening a popup sheet. */}
            {activeEngine === 'nabr' ? (
              <div
                className={`fixed left-1/2 -translate-x-1/2 w-[min(94vw,40rem)] max-h-[62vh] overflow-y-auto rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white/97 dark:bg-[#131A17]/97 backdrop-blur-md shadow-2xl ${
                  classicSheetOpen ? '' : 'hidden'
                } ${fullscreenPopup ? 'bottom-24 z-[58]' : 'bottom-40 lg:bottom-24 z-40'}`}
              >
                <div className="px-5 py-3 border-b border-[#E6ECE7] dark:border-[#212C27] flex items-center justify-between sticky top-0 bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-sm">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-amber-500" />
                    <span>{activeEngineLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setClassicSheetOpen(false)}
                    className="text-[11px] font-semibold px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    {c.hide}
                  </button>
                </div>
                <div className="p-4">
                  <NabrTahsinPanel
                    ref={nabrPanelRef}
                    surahNumber={activeDockSurahNum}
                    ayahNumber={activeDockAyahNum}
                    contextLabel="Tadarus"
                    onWordStatuses={handleNabrStatuses}
                    onStatusChange={(st, err) => {
                      const prev = nabrPrevStatusRef.current;
                      nabrPrevStatusRef.current = st;
                      setNabrLiveStatus(st);
                      setIsLiveReciting(st !== 'idle');
                      if (prev === 'idle' && (st === 'connecting' || st === 'listening')) {
                        setClassicSheetOpen(false);
                        if (!fullscreenPopup) {
                          openFullscreenView();
                        }
                      }
                      if (st === 'listening') {
                        setNabrTutorDismissedId(null);
                        nabrOrchestratorRef.current?.setReciting(true);
                      } else if (st === 'idle' && prev !== 'idle') {
                        if (nabrPauseTimerRef.current !== null) {
                          window.clearTimeout(nabrPauseTimerRef.current);
                          nabrPauseTimerRef.current = null;
                        }
                        const orch = nabrOrchestratorRef.current;
                        const latest = nabrLatestStateRef.current;
                        if (orch) {
                          orch.setReciting(false);
                          if (
                            latest &&
                            (latest.confirmedKeys.size > 0 ||
                              latest.mistakes.length > 0 ||
                              latest.skippedKeys.size > 0)
                          ) {
                            const anchorSurah = latest.position?.chapter ?? latest.surahNumber;
                            const anchorAyah = latest.position?.verse ?? latest.startAyah;
                            const meta = SURAHS.find((s) => s.number === anchorSurah);
                            const curSnap = orch.getSnapshot();
                            if (curSnap.status === 'idle' || curSnap.status === 'cancelled') {
                              orch.startSession(anchorSurah, anchorAyah, meta?.name);
                            }
                            orch.ingestNabrState({
                              state: latest,
                              surahName: meta?.name,
                              resolveWordLabel: resolveArabicWordAt,
                              sessionEnded: true,
                            });
                            orch.setNaturalPause(true);
                          }
                        }
                      }
                      if (err && err !== lastEngineErrorRef.current && !classicSheetOpen) {
                        lastEngineErrorRef.current = err;
                        showToast(err);
                      } else if (!err) {
                        lastEngineErrorRef.current = null;
                      }
                    }}
                  />
                  {/* Pro AI Coach · Gemini Q&A synced to Nabr's confirmed findings */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const q = nabrQuestionDraft.trim();
                      if (!q || !nabrOrchestratorRef.current) return;
                      setNabrQuestionDraft('');
                      void nabrOrchestratorRef.current.askLearnerQuestion(q);
                    }}
                    className="mt-3 pt-3 border-t border-[#E6ECE7] dark:border-[#212C27] flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={nabrQuestionDraft}
                      onChange={(e) => setNabrQuestionDraft(e.target.value)}
                      placeholder={
                        language === 'en'
                          ? 'Ask AI Coach · Gemini about Nabr feedback…'
                          : language === 'ar'
                            ? 'اسأل المعلّم الذكي عن ملاحظة Nabr…'
                            : 'Tanya AI Coach · Gemini tentang catatan Nabr…'
                      }
                      className="flex-1 min-w-0 rounded-xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#F8FAF8] dark:bg-[#0D1210] px-3 py-2 text-xs text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30"
                    />
                    <button
                      type="submit"
                      disabled={!nabrQuestionDraft.trim() || Boolean(nabrTutorSnap?.tutorInFlight)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0F5132] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B3E26] disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{language === 'en' ? 'Ask' : language === 'ar' ? 'إرسال' : 'Tanya'}</span>
                    </button>
                  </form>
                </div>
              </div>
            ) : activeEngine === 'tilawa' ? (
              <div
                className={`fixed left-1/2 -translate-x-1/2 w-[min(94vw,40rem)] max-h-[62vh] overflow-y-auto rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white/97 dark:bg-[#131A17]/97 backdrop-blur-md shadow-2xl ${
                  classicSheetOpen ? '' : 'hidden'
                } ${fullscreenPopup ? 'bottom-24 z-[58]' : 'bottom-40 lg:bottom-24 z-40'}`}
              >
                <div className="px-5 py-3 border-b border-[#E6ECE7] dark:border-[#212C27] flex items-center justify-between sticky top-0 bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-sm">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                    <span>{activeEngineLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setClassicSheetOpen(false)}
                    className="text-[11px] font-semibold px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    {c.hide}
                  </button>
                </div>
                <div className="p-4">
                  <TilawaTahsinPanel
                    ref={tilawaPanelRef}
                    surahNumber={activeDockSurahNum}
                    ayahNumber={activeDockAyahNum}
                    toAyahNumber={studioMode === 'focus' ? activeDockAyahNum : undefined}
                    continuousMushaf={isMushafMode}
                    contextLabel="Tadarus"
                    onWordStatuses={handleTilawaStatuses}
                    onOrchestratorSnapshot={(snap) => setTilawaTutorSnap(snap)}
                    resolveWordLabel={resolveArabicWordAt}
                    onStatusChange={(st, err) => {
                      const prev = tilawaPrevStatusRef.current;
                      tilawaPrevStatusRef.current = st;
                      setTilawaLiveStatus(st);
                      setIsLiveReciting(st === 'listening');
                      if (prev === 'idle' && (st === 'loading' || st === 'listening')) {
                        setClassicSheetOpen(false);
                        if (!fullscreenPopup) {
                          openFullscreenView();
                        }
                      }
                      if (st === 'listening') {
                        setTilawaTutorDismissedId(null);
                      }
                      if (err && err !== lastEngineErrorRef.current && !classicSheetOpen) {
                        lastEngineErrorRef.current = err;
                        showToast(err);
                      } else if (!err) {
                        lastEngineErrorRef.current = null;
                      }
                    }}
                  />
                </div>
              </div>
            ) : (
              <div
                className={`fixed left-1/2 -translate-x-1/2 w-[min(94vw,40rem)] max-h-[62vh] overflow-y-auto rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white/97 dark:bg-[#131A17]/97 backdrop-blur-md shadow-2xl ${
                  classicSheetOpen ? '' : 'hidden'
                } ${fullscreenPopup ? 'bottom-24 z-[58]' : 'bottom-40 lg:bottom-24 z-40'}`}
              >
                <div className="px-5 py-3 border-b border-[#E6ECE7] dark:border-[#212C27] flex items-center justify-between sticky top-0 bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-sm">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                    <span>{activeEngineLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setClassicSheetOpen(false)}
                    className="text-[11px] font-semibold px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    {c.hide}
                  </button>
                </div>
                <div className="p-4">
                  <TajweedFormerPanel
                    ref={tajweedPanelRef}
                    surahNumber={activeDockSurahNum}
                    ayahNumber={activeDockAyahNum}
                    contextLabel="Tadarus"
                    onEngineResult={handleEngineResult}
                    onLiveFollow={(text) => handleLiveFollow(text, 'speech')}
                    onLivePreview={(p) => setTajweedLivePreview(p.settled || p.tentative ? p : null)}
                    onListeningChange={(listening) => {
                      const prev = tajweedPrevListeningRef.current;
                      tajweedPrevListeningRef.current = listening;
                      setIsLiveReciting(listening);
                      if (listening) {
                        if (!prev && !fullscreenPopup) {
                          setClassicSheetOpen(false);
                          openFullscreenView();
                        }
                        clearHighlights();
                        setTajweedTutorDismissedId(null);
                        setTajweedLivePreview(null);
                      } else {
                        setTajweedLivePreview(null);
                      }
                    }}
                    onOrchestratorSnapshot={(snap) => setTajweedTutorSnap(snap)}
                    onStatusChange={(st, err) => {
                      setTajweedLiveStatus(st);
                      if (err && err !== lastEngineErrorRef.current && !classicSheetOpen) {
                        lastEngineErrorRef.current = err;
                        showToast(err);
                      } else if (!err) {
                        lastEngineErrorRef.current = null;
                      }
                    }}
                    onStartQariFallback={(s, a, loops = 3) => startQariLoopDrill(s, a, loops)}
                    onDrillLogged={({ surahNumber: s, ayahNumber: a, loops }) => logDrillToHistory(s, a, loops)}
                  />
                </div>
              </div>
            )}

            {/* Compact non-judging live RTL transcript ribbon while TajweedFormer is listening */}
            {!classicSheetOpen &&
              activeEngine === 'quranlab' &&
              tajweedLiveStatus === 'listening' &&
              tajweedLivePreview &&
              (tajweedLivePreview.settled || tajweedLivePreview.tentative) && (
                <div
                  className={`fixed left-1/2 -translate-x-1/2 w-[min(92vw,32rem)] rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-md shadow-lg px-3.5 py-2 flex items-center gap-2.5 ${
                    fullscreenPopup ? 'bottom-22 z-[54]' : 'bottom-38 lg:bottom-24 z-[29]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                    <span>{language === 'en' ? 'Live' : language === 'ar' ? 'مباشر' : 'Live'}</span>
                  </span>
                  <p
                    dir="rtl"
                    className="font-arabic text-base leading-relaxed truncate flex-1 text-end text-[#17211C] dark:text-[#EEF2EE]"
                  >
                    <span>{tajweedLivePreview.settled}</span>
                    {tajweedLivePreview.tentative && (
                      <span className="opacity-55">
                        {tajweedLivePreview.settled ? ' ' : ''}
                        {tajweedLivePreview.tentative}
                      </span>
                    )}
                  </p>
                </div>
              )}

            {/* Compact live Tilawa status / away ribbon when sheet is closed */}
            {!classicSheetOpen &&
              activeEngine === 'tilawa' &&
              tilawaLiveStatus === 'listening' &&
              tilawaState &&
              (tilawaState.away ||
                tilawaState.trackerState === 'acquiring' ||
                tilawaState.trackerState === 'ambiguous') && (
                <div
                  className={`fixed left-1/2 -translate-x-1/2 w-[min(92vw,30rem)] rounded-2xl border px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] backdrop-blur-md shadow-lg ${
                    tilawaState.away
                      ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/95 dark:bg-amber-950/90 text-amber-900 dark:text-amber-100'
                      : 'border-sky-200/80 dark:border-sky-800/60 bg-white/95 dark:bg-[#131A17]/95 text-sky-800 dark:text-sky-200'
                  } ${fullscreenPopup ? 'bottom-22 z-[54]' : 'bottom-38 lg:bottom-24 z-[29]'}`}
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span
                      className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                        tilawaState.away ? 'bg-amber-500' : 'bg-sky-500'
                      }`}
                    />
                    {tilawaState.away ? (
                      <span>
                        {language === 'en'
                          ? `Heard at ${SURAHS.find((s) => s.number === tilawaState.away!.surah)?.name ?? `QS. ${tilawaState.away.surah}`}:${tilawaState.away.ayah}`
                          : language === 'ar'
                            ? `سُمع في ${SURAHS.find((s) => s.number === tilawaState.away!.surah)?.name ?? tilawaState.away.surah}:${tilawaState.away.ayah}`
                            : `Terdeteksi di ${SURAHS.find((s) => s.number === tilawaState.away!.surah)?.name ?? `QS. ${tilawaState.away.surah}`}:${tilawaState.away.ayah}`}
                      </span>
                    ) : tilawaState.trackerState === 'ambiguous' ? (
                      <span>
                        {language === 'en'
                          ? 'Confirming ayah position…'
                          : language === 'ar'
                            ? 'تأكيد موضع الآية…'
                            : 'Memastikan posisi ayat…'}
                      </span>
                    ) : (
                      <span>
                        {language === 'en'
                          ? 'Listening — finding ayah…'
                          : language === 'ar'
                            ? 'يستمع — جارٍ تحديد الآية…'
                            : 'Mendengarkan — mencari ayat…'}
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] opacity-75 shrink-0">
                    {tilawaState.mode === 'free'
                      ? language === 'en'
                        ? 'Find by Reciting'
                        : language === 'ar'
                          ? 'تلاوة حرة'
                          : 'Tilawah Bebas'
                      : language === 'en'
                        ? 'Memorization'
                        : language === 'ar'
                          ? 'حفظ'
                          : 'Hafalan'}
                  </span>
                </div>
              )}

            {/* Compact non-blocking AI Coach · Gemini card synced to Nabr Live, Tilawa Offline, or TajweedFormer */}
            {!classicSheetOpen && (() => {
              const isNabr = activeEngine === 'nabr';
              const isTilawa = activeEngine === 'tilawa';
              const snap = isNabr ? nabrTutorSnap : isTilawa ? tilawaTutorSnap : tajweedTutorSnap;
              const dismissedId = isNabr
                ? nabrTutorDismissedId
                : isTilawa
                  ? tilawaTutorDismissedId
                  : tajweedTutorDismissedId;
              const showCard =
                Boolean(snap?.tutorInFlight) ||
                Boolean(snap?.activeTutorResponse && snap.activeTutorResponse.eventId !== dismissedId);
              if (!showCard) return null;
              const engineTitle = isNabr ? 'Nabr' : isTilawa ? 'Tilawa' : 'TajweedFormer';
              return (
                <div
                  className={`fixed left-1/2 -translate-x-1/2 w-[min(92vw,32rem)] rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-md shadow-xl px-3.5 py-2.5 text-xs ${
                    fullscreenPopup ? 'bottom-22 z-[55]' : 'bottom-38 lg:bottom-24 z-30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F5132] dark:text-[#8AD1A8] truncate">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {language === 'en'
                          ? `${engineTitle} → AI Tutor Review · Gemini`
                          : language === 'ar'
                            ? `${engineTitle} ← مراجعة المعلّم الذكي · Gemini`
                            : `${engineTitle} → Ulasan Ustadz AI · Gemini`}
                      </span>
                      {snap?.activeTutorResponse?.isFallback && (
                        <span className="text-[10px] font-normal text-amber-700 dark:text-amber-300">
                          · {language === 'en' ? 'Text' : 'Teks'}
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setNabrTutorVoice((v) => {
                            const next = !v;
                            tajweedPanelRef.current?.setVoiceEnabled(next);
                            tilawaPanelRef.current?.setVoiceEnabled(next);
                            return next;
                          });
                        }}
                        aria-label={nabrTutorVoice ? 'Mute tutor voice' : 'Unmute tutor voice'}
                        className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#4F5E56] dark:text-[#9FB0A7]"
                      >
                        {nabrTutorVoice ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => startQariLoopDrill(activeDockSurahNum, activeDockAyahNum, 3)}
                        title={language === 'en' ? 'Loop Qari 3×' : language === 'ar' ? 'تكرار القارئ 3×' : 'Ulang Qari 3×'}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[10px] font-semibold text-[#0F5132] dark:text-[#8AD1A8]"
                      >
                        <Repeat className="w-3 h-3" />
                        <span>3×</span>
                      </button>
                      {snap?.activeTutorResponse && (
                        <button
                          type="button"
                          onClick={() => {
                            const id = snap.activeTutorResponse!.eventId;
                            if (isNabr) setNabrTutorDismissedId(id);
                            else if (isTilawa) setTilawaTutorDismissedId(id);
                            else setTajweedTutorDismissedId(id);
                          }}
                          aria-label={c.close}
                          className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#4F5E56] dark:text-[#9FB0A7]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {snap?.tutorInFlight && !snap.activeTutorResponse ? (
                    <p className={`inline-flex items-center gap-1.5 ${mutedTextClass}`}>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        {language === 'en'
                          ? `Syncing AI Coach · Gemini with ${engineTitle}…`
                          : language === 'ar'
                            ? `جارٍ مزامنة المعلّم الذكي مع ${engineTitle}…`
                            : `Menyelaraskan AI Coach · Gemini dengan ${engineTitle}…`}
                      </span>
                    </p>
                  ) : (
                    snap?.activeTutorResponse && (
                      <div className="space-y-0.5 leading-relaxed">
                        <p className="text-[#17211C] dark:text-[#EEF2EE]">
                          {snap.activeTutorResponse.text}
                        </p>
                        {snap.activeTutorResponse.repeatPrompt && (
                          <p className="text-[11px] font-medium text-[#0F5132] dark:text-[#8AD1A8]">
                            {snap.activeTutorResponse.repeatPrompt}
                          </p>
                        )}
                      </div>
                    )
                  )}
                </div>
              );
            })()}

            {/* Floating Bottom Mic Bar for Nabr Live (Pro) / Tilawa Offline / TajweedFormer (Direct Start/Stop, No Popup) */}
            {(() => {
              const engineStatus =
                activeEngine === 'nabr'
                  ? nabrLiveStatus
                  : activeEngine === 'tilawa'
                    ? tilawaLiveStatus
                    : tajweedLiveStatus;
              const isListening = engineStatus === 'listening';
              const isBusy =
                engineStatus === 'connecting' ||
                engineStatus === 'reconnecting' ||
                engineStatus === 'loading' ||
                engineStatus === 'finishing';
              const statusSubtitle = isListening
                ? language === 'en'
                  ? 'Listening live…'
                  : language === 'ar'
                    ? 'يستمع الآن…'
                    : 'Mendengarkan…'
                : isBusy
                  ? language === 'en'
                    ? 'Preparing…'
                    : language === 'ar'
                      ? 'جارٍ التحضير…'
                      : 'Menghubungkan…'
                  : isMushafMode
                    ? `${c.pageLabel} ${mushafPage} · ${activeDockSurahName}:${activeDockAyahNum}`
                    : `${activeDockSurahName}:${activeDockAyahNum}`;
              return (
                <div
                  className={`fixed left-1/2 -translate-x-1/2 flex items-center gap-2 sm:gap-3 rounded-full border border-[#DCE3DD] dark:border-[#24302A] bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-md shadow-xl ps-3 pe-2.5 py-2 max-w-[95vw] ${
                    fullscreenPopup ? 'bottom-5 z-[56]' : 'bottom-20 lg:bottom-6 z-30'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => playReferenceAudio(false)}
                    aria-label="Qari 1x"
                    className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${
                      playingQari && !slowQari
                        ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                        : 'border-[#DCE3DD] dark:border-[#24302A] text-[#4F5E56] dark:text-[#9FB0A7]'
                    }`}
                  >
                    {playingQari && !slowQari ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => playReferenceAudio(true)}
                    className={`hidden sm:inline-flex px-2 h-9 rounded-full border items-center justify-center text-[11px] font-mono font-semibold shrink-0 ${
                      playingQari && slowQari
                        ? 'border-[#0F5132] bg-[#0F5132] text-white'
                        : 'border-[#DCE3DD] dark:border-[#24302A] text-[#4F5E56] dark:text-[#9FB0A7]'
                    }`}
                  >
                    0.75×
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfigOpen(true)}
                    title={c.engineSection}
                    className="leading-tight px-1 min-w-0 text-start hover:opacity-80 transition-opacity"
                  >
                    <p className="text-[11px] font-semibold flex items-center gap-1 truncate">
                      {activeEngine === 'nabr' && <Crown className="w-3 h-3 text-amber-500 shrink-0" />}
                      <span>{activeEngineLabel}</span>
                    </p>
                    <p
                      className={`text-[10px] truncate ${
                        isListening
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : mutedTextClass
                      }`}
                    >
                      {statusSubtitle}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setClassicSheetOpen((v) => !v)}
                    aria-label={c.openEnginePanel}
                    title={c.openEnginePanel}
                    className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                      classicSheetOpen
                        ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                        : 'border-[#DCE3DD] dark:border-[#24302A] text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setClassicSheetOpen(false);
                      if (!isListening && !isBusy && !fullscreenPopup) {
                        openFullscreenView();
                      }
                      if (activeEngine === 'nabr') {
                        nabrPanelRef.current?.toggle();
                      } else if (activeEngine === 'tilawa') {
                        tilawaPanelRef.current?.toggle();
                      } else {
                        tajweedPanelRef.current?.toggle();
                      }
                    }}
                    aria-label={isListening || isBusy ? c.hide : activeEngineLabel}
                    className={`w-12 h-12 rounded-full text-white flex items-center justify-center shrink-0 shadow-md active:scale-95 transition-all ${
                      isListening || isBusy
                        ? 'bg-rose-600 hover:bg-rose-700 ring-4 ring-rose-500/25'
                        : 'bg-[#0F5132] hover:bg-[#0B3E26] ring-4 ring-[#0F5132]/15 dark:ring-[#7BC49A]/20'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isListening ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : (
                      <Mic className="w-5 h-5" />
                    )}
                  </button>
                </div>
              );
            })()}
          </>
        )
      )}

      {/* Auto-Hiding Start Navigator Drawer (Matches TafhimView) */}
      {navOpen && (
        <div className="fixed inset-0 z-[64] flex">
          <div onClick={() => setNavOpen(false)} className="fixed inset-0 bg-black/35 backdrop-blur-[1px]" />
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

            <div className="p-3 border-b border-[#E3E9E4] dark:border-[#212C27] space-y-2.5">
              <div className="grid grid-cols-3 p-1 rounded-lg bg-[#EEF2EF] dark:bg-[#19221E] text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setNavTab('surah')}
                  className={`py-1 rounded-md ${
                    navTab === 'surah' ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs' : mutedTextClass
                  }`}
                >
                  {c.tabSurah}
                </button>
                <button
                  type="button"
                  onClick={() => setNavTab('juz')}
                  className={`py-1 rounded-md ${
                    navTab === 'juz' ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs' : mutedTextClass
                  }`}
                >
                  {c.tabJuz}
                </button>
                <button
                  type="button"
                  onClick={() => setNavTab('page')}
                  className={`py-1 rounded-md ${
                    navTab === 'page' ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs' : mutedTextClass
                  }`}
                >
                  {c.tabPage}
                </button>
              </div>
              {navTab === 'surah' && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 text-[#5E6E66]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={c.searchPlaceholder}
                    className="w-full rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0D1210] ps-8 pe-3 py-1.5 text-xs"
                  />
                </div>
              )}
              {navTab === 'page' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Math.min(604, Math.max(1, Number(mushafPageInput) || 1));
                    tilawaPanelRef.current?.stop();
                    setMushafPage(n);
                    setMushafPageInput(String(n));
                    selectStudioMode('mushaf');
                    setTab('tahsin');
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
                    placeholder="1–604"
                    className="flex-1 rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-1.5 text-xs font-mono tabular-nums"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26]"
                  >
                    OK
                  </button>
                </form>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {navTab === 'surah'
                ? filteredSurahs.map((s) => {
                    const active = isMushafMode
                      ? mushafPageSurahs.some((ms) => ms.number === s.number)
                      : s.number === selectedSurah;
                    return (
                      <button
                        key={s.number}
                        type="button"
                        onClick={() => {
                          setSelectedSurah(s.number);
                          if (isMushafMode && s.startPage) {
                            setMushafPage(s.startPage);
                            lastMushafSyncedSurahRef.current = s.number;
                          }
                          setTab('tahsin');
                          setNavOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-start text-xs transition-colors ${
                          active
                            ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] font-semibold'
                            : 'hover:bg-black/5 dark:hover:bg-white/5'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-[11px] w-6 opacity-70 tabular-nums shrink-0">
                            {s.number}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium">{s.name}</p>
                            <p className="text-[10px] opacity-65 truncate">
                              {s.meaningId} · {c.pageLabel} {s.startPage}
                            </p>
                          </div>
                        </div>
                        <span className="font-arabic text-base shrink-0">{s.arabicName}</span>
                      </button>
                    );
                  })
                : navTab === 'juz'
                  ? Array.from({ length: 30 }, (_, i) => i + 1).map((juzNum) => {
                      const first = SURAHS.find((s) => s.startJuz === juzNum) ?? SURAHS[0];
                      const juzStartPage = JUZ_START_PAGES[juzNum - 1] ?? first.startPage;
                      const active = isMushafMode && mushafCurrentJuz === juzNum;
                      return (
                        <button
                          key={juzNum}
                          type="button"
                          onClick={() => {
                            if (isMushafMode) {
                              setMushafPage(juzStartPage);
                            } else {
                              setSelectedSurah(first.number);
                            }
                            setTab('tahsin');
                            setNavOpen(false);
                          }}
                          className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between text-xs transition-colors ${
                            active
                              ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] font-semibold'
                              : 'hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <span className="font-semibold">{c.juzLabel(juzNum)}</span>
                          <span className={mutedTextClass}>
                            {first.name} · {c.pageLabel} {juzStartPage}
                          </span>
                        </button>
                      );
                    })
                  : (
                    <div className="grid grid-cols-5 gap-1.5 p-1">
                      {Array.from({ length: 604 }, (_, i) => i + 1).map((pg) => {
                        const active = isMushafMode && mushafPage === pg;
                        return (
                          <button
                            key={pg}
                            type="button"
                            onClick={() => {
                              setMushafPage(pg);
                              setMushafPageInput(String(pg));
                              selectStudioMode('mushaf');
                              setTab('tahsin');
                              setNavOpen(false);
                            }}
                            className={`py-2 rounded-lg text-[11px] font-mono tabular-nums transition-colors ${
                              active
                                ? 'bg-[#0F5132] text-white font-semibold'
                                : 'bg-black/[0.03] dark:bg-white/[0.04] hover:bg-[#E8F1EC] dark:hover:bg-[#173024]'
                            }`}
                          >
                            {pg}
                          </button>
                        );
                      })}
                    </div>
                  )}
            </div>
          </aside>
        </div>
      )}

      {/* Auto-Hiding End Side Panel: Tadarus Configurations (Matches TafhimView) */}
      {configOpen && (
        <div className={`fixed inset-0 z-[64] flex justify-end ${configPinned ? 'pointer-events-none' : ''}`}>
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
              {/* Page Layout Switcher (1 Ayat | 7 Ayat | Mushaf Per Halaman) */}
              <section className="space-y-2.5">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097] flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                  <span>{c.viewModeSection}</span>
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'focus' as StudioMode, label: c.mode1 },
                    { id: 'live' as StudioMode, label: c.mode7 },
                    { id: 'mushaf' as StudioMode, label: c.modeMushaf },
                  ]).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        selectStudioMode(opt.id);
                        setTab('tahsin');
                      }}
                      className={`py-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                        studioMode === opt.id
                          ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                          : 'border-[#DCE3DD] dark:border-[#24302A]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* AI Tahsin Engine Selection (Pro/Admin can freely switch among Nabr, TajweedFormer, and Gemini) */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823] space-y-2.5">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                  {c.engineSection}
                </p>

                {isPro && (
                  <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>
                      {c.proLockedNote}
                      {adminProAccess ? ' (Admin)' : ''}
                    </span>
                  </p>
                )}

                <div className="space-y-2">
                  {isPro ? (
                    <button
                      type="button"
                      onClick={() => selectEngine('nabr')}
                      className={`w-full text-start rounded-xl border p-3 transition-colors ${
                        activeEngine === 'nabr'
                          ? 'border-amber-500 bg-amber-50/75 dark:bg-amber-950/30'
                          : 'border-[#DCE3DD] dark:border-[#24302A] hover:border-amber-400/60'
                      }`}
                    >
                      <p className="font-semibold flex items-center gap-1.5 text-amber-900 dark:text-amber-200">
                        <Crown className="w-3.5 h-3.5 text-amber-500" />
                        <span>{c.engineNabr}</span>
                      </p>
                      <p className={`text-[11px] mt-0.5 ${mutedTextClass}`}>{c.engineNabrDesc}</p>
                    </button>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#DCE3DD] dark:border-[#24302A] p-3 opacity-70">
                      <p className="font-semibold flex items-center gap-1.5">
                        <Crown className="w-3.5 h-3.5 text-amber-500" />
                        <span>{c.engineNabr}</span>
                      </p>
                      <p className={`text-[11px] mt-0.5 ${mutedTextClass}`}>{c.engineNabrDesc}</p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => selectEngine('gemini')}
                    className={`w-full text-start rounded-xl border p-3 transition-colors ${
                      activeEngine === 'gemini'
                        ? 'border-[#0F5132] bg-[#E8F1EC]/70 dark:bg-[#173024]/70'
                        : 'border-[#DCE3DD] dark:border-[#24302A] hover:border-[#0F5132]/40'
                    }`}
                  >
                    <p className="font-semibold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                      <span>{c.engineGemini}</span>
                    </p>
                    <p className={`text-[11px] mt-0.5 ${mutedTextClass}`}>{c.engineGeminiDesc}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectEngine('quranlab')}
                    className={`w-full text-start rounded-xl border p-3 transition-colors ${
                      activeEngine === 'quranlab'
                        ? 'border-[#0F5132] bg-[#E8F1EC]/70 dark:bg-[#173024]/70'
                        : 'border-[#DCE3DD] dark:border-[#24302A] hover:border-[#0F5132]/40'
                    }`}
                  >
                    <p className="font-semibold">{c.engineTf}</p>
                    <p className={`text-[11px] mt-0.5 ${mutedTextClass}`}>{c.engineTfDesc}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectEngine('tilawa')}
                    className={`w-full text-start rounded-xl border p-3 transition-colors ${
                      activeEngine === 'tilawa'
                        ? 'border-[#0F5132] bg-[#E8F1EC]/70 dark:bg-[#173024]/70'
                        : 'border-[#DCE3DD] dark:border-[#24302A] hover:border-[#0F5132]/40'
                    }`}
                  >
                    <p className="font-semibold flex items-center justify-between gap-2">
                      <span>{c.engineTilawa}</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#0F5132] dark:text-[#7BC49A]">
                        Offline
                      </span>
                    </p>
                    <p className={`text-[11px] mt-0.5 ${mutedTextClass}`}>{c.engineTilawaDesc}</p>
                  </button>
                </div>

                {activeEngine === 'gemini' && (
                  <label className="flex items-center justify-between pt-1 cursor-pointer select-none">
                    <span className="text-[12px] text-[#27342E] dark:text-[#D1DDD6]">
                      {c.liveModeLabel}
                    </span>
                    <input
                      type="checkbox"
                      checked={geminiLiveMode}
                      onChange={(e) => setGeminiLiveMode(e.target.checked)}
                      className="w-4 h-4 accent-[#0F5132]"
                    />
                  </label>
                )}

                <label className="flex items-center justify-between pt-1 cursor-pointer select-none">
                  <span className="text-[12px] text-[#27342E] dark:text-[#D1DDD6]">
                    {c.autoKhatamLabel}
                  </span>
                  <input
                    type="checkbox"
                    checked={autoKhatamPrompt}
                    onChange={(e) => toggleAutoKhatamPrompt(e.target.checked)}
                    className="w-4 h-4 accent-[#0F5132]"
                  />
                </label>
              </section>

              {/* Reading Display Toggles */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823] space-y-2.5">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                  {c.displaySection}
                </p>
                {[
                  { label: c.wbw, checked: showWbw, onChange: setShowWbw },
                  { label: c.latin, checked: prefs.showLatin, onChange: (v: boolean) => updatePref('showLatin', v) },
                  { label: c.trans, checked: prefs.showTranslation, onChange: (v: boolean) => updatePref('showTranslation', v) },
                  { label: c.tajwid, checked: showTajwid, onChange: setShowTajwid },
                  { label: c.autoNext, checked: prefs.autoPlayNext, onChange: (v: boolean) => updatePref('autoPlayNext', v) },
                ].map((item) => (
                  <label key={item.label} className="flex items-center justify-between py-1 cursor-pointer select-none">
                    <span className="text-[13px] text-[#27342E] dark:text-[#D1DDD6]">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.onChange(e.target.checked)}
                      className="w-4 h-4 accent-[#0F5132]"
                    />
                  </label>
                ))}
              </section>

              {/* Waqf Legend */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823]">
                <WaqfLegendStrip language={language} compact />
              </section>

              {/* Theme & Typography */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823] space-y-3.5">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                  {c.themeSection}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'auto' as PaperTheme, label: c.themeAuto },
                    { id: 'clean' as PaperTheme, label: c.themeClean },
                    { id: 'sepia' as PaperTheme, label: c.themeSepia },
                  ]).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPaperTheme(t.id)}
                      className={`py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                        paperTheme === t.id
                          ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                          : 'border-[#DCE3DD] dark:border-[#24302A]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div>
                  <span className="block mb-1.5 text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    {c.arabicSize}
                  </span>
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#F1F5F2] dark:bg-[#19221E]">
                    {SIZE_ORDER.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => updatePref('arabicSize', sz)}
                        className={`py-1 rounded-md text-[11px] font-semibold ${
                          prefs.arabicSize === sz
                            ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                            : mutedTextClass
                        }`}
                      >
                        {sz.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block mb-1.5 text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    {c.widthLabel}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'compact' as MeasureWidth, label: c.widthCompact },
                      { id: 'comfortable' as MeasureWidth, label: c.widthComfort },
                      { id: 'wide' as MeasureWidth, label: c.widthWide },
                    ]).map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setMeasureWidth(w.id)}
                        className={`py-1.5 rounded-lg border text-[11px] font-medium ${
                          measureWidth === w.id
                            ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                            : 'border-[#DCE3DD] dark:border-[#24302A]'
                        }`}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Qari Audio, Repeat A-B & Sleep Timer */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823] space-y-3">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                  {c.audioSection}
                </p>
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
                  className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2.5 py-2 text-xs font-medium"
                >
                  {QARI_OPTIONS.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.shortName}
                    </option>
                  ))}
                </select>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Repeat className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                    <span>{c.repeatLabel}</span>
                  </span>
                  <select
                    aria-label={c.repeatLabel}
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
                    className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2 py-1 text-[11px] font-mono"
                  >
                    <option value="1">1×</option>
                    <option value="3">3×</option>
                    <option value="5">5×</option>
                    <option value="10">10×</option>
                    <option value="inf">∞</option>
                  </select>
                  {repeatCount !== 1 && ayahs.length > 0 && (
                    <>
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
                        }}
                        className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2 py-1 text-[11px] font-mono"
                      >
                        {ayahs.map((ay) => (
                          <option key={ay.number} value={ay.number}>
                            A:{ay.number}
                          </option>
                        ))}
                      </select>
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
                        }}
                        className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2 py-1 text-[11px] font-mono"
                      >
                        {ayahs.map((ay) => (
                          <option key={ay.number} value={ay.number}>
                            B:{ay.number}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                  {playingQari && repeatCount !== 1 && (
                    <span className="font-mono text-[10px] text-[#0F5132] dark:text-[#8AD1A8]">
                      {repeatCount === 'inf' ? `#${loopIter + 1}/∞` : `${loopIter + 1}/${repeatCount}`}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Moon className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                    <span>{sleepActive ? formatSleepRemaining(sleepRemainingSec) : c.timerOff}</span>
                  </span>
                  <select
                    aria-label="Sleep timer"
                    value={sleepMinutes}
                    onChange={(e) => {
                      const mins = Number(e.target.value) as SleepTimerMinutes;
                      if (mins === 0) clearSleepTimer();
                      else setSleepMinutes(mins);
                    }}
                    className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2 py-1 text-[11px] font-mono"
                  >
                    {SLEEP_TIMER_PRESETS.map((m) => (
                      <option key={m} value={m}>
                        {m === 0 ? c.timerOff : `${m}m`}
                      </option>
                    ))}
                  </select>
                </div>
              </section>

              {/* Quick Tools */}
              <section className="pt-5 border-t border-[#E6ECE7] dark:border-[#1E2823] space-y-2">
                <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                  {c.toolsSection}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setConfigOpen(false);
                    setStartModalOpen(true);
                  }}
                  className="w-full py-2 px-3 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-medium text-start hover:border-[#0F5132]/50 inline-flex items-center gap-2"
                >
                  <Compass className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                  <span>{c.startQuickBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfigOpen(false);
                    setHistoryOpen(true);
                  }}
                  className="w-full py-2 px-3 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-medium text-start hover:border-[#0F5132]/50 inline-flex items-center gap-2"
                >
                  <History className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                  <span>{c.historyDrawerTitle}</span>
                </button>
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
              </section>
            </div>
          </aside>
        </div>
      )}

      {/* Unified End-of-Recitation Resume Modal + Integrated Setor Khatam */}
      {resumeData && (
        <div className="fixed inset-0 z-[66] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 shadow-2xl space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                    resumeData.tone === 'kuat'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : resumeData.tone === 'baik'
                        ? 'text-sky-700 dark:text-sky-300'
                        : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {resumeData.badgeText} · {resumeData.engineLabel}
                  </span>
                </p>
                <h3 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  {language === 'en'
                    ? 'Recitation Resume'
                    : language === 'ar'
                      ? 'ملخص التلاوة'
                      : 'Resume Bacaan'}
                </h3>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  QS. {resumeData.surahName} : {resumeData.fromAyah}
                  {resumeData.toAyah > resumeData.fromAyah ? `–${resumeData.toAyah}` : ''} · Juz {resumeData.juz}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResumeData(null)}
                aria-label={c.close}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Key Metrics */}
            <dl className="grid grid-cols-3 gap-2.5 text-center">
              <div className={`rounded-2xl py-3 px-2 ${subSurfaceClass}`}>
                <dt className="text-[10px] text-[#5E6E66] dark:text-[#8FA097]">
                  {language === 'en' ? 'Words Read' : language === 'ar' ? 'كلمات مقروءة' : 'Kata Terbaca'}
                </dt>
                <dd className="mt-0.5 text-base font-mono font-semibold tabular-nums text-[#0F5132] dark:text-[#8AD1A8]">
                  {resumeData.wordsFollowed}/{resumeData.totalWords || '—'}
                </dd>
              </div>
              <div className={`rounded-2xl py-3 px-2 ${subSurfaceClass}`}>
                <dt className="text-[10px] text-[#5E6E66] dark:text-[#8FA097]">
                  {language === 'en' ? 'Focus Notes' : language === 'ar' ? 'ملاحظات' : 'Catatan Kata'}
                </dt>
                <dd className="mt-0.5 text-base font-mono font-semibold tabular-nums">
                  {resumeData.focusPoints.length}
                </dd>
              </div>
              <div className={`rounded-2xl py-3 px-2 ${subSurfaceClass}`}>
                <dt className="text-[10px] text-[#5E6E66] dark:text-[#8FA097]">
                  {language === 'en' ? 'Duration' : language === 'ar' ? 'المدة' : 'Durasi'}
                </dt>
                <dd className="mt-0.5 text-base font-mono font-semibold tabular-nums">
                  {`${String(Math.floor(resumeData.durationSec / 60)).padStart(2, '0')}:${String(resumeData.durationSec % 60).padStart(2, '0')}`}
                </dd>
              </div>
            </dl>

            {/* Summary */}
            {resumeData.summary && (
              <p className="text-sm leading-relaxed text-[#27342E] dark:text-[#D1DDD6]">
                {resumeData.summary}
              </p>
            )}

            {/* Heard Transcript */}
            {resumeData.heardTranscript && (
              <div className={`pt-3 border-t ${dividerClass} space-y-1`}>
                <p className="text-[11px] font-medium text-[#5E6E66] dark:text-[#8FA097]">
                  {language === 'en' ? 'Heard recitation' : language === 'ar' ? 'ما سُمع' : 'Bacaan yang terdengar'}
                </p>
                <p dir="rtl" className="font-arabic text-xl leading-[2] text-start">
                  {resumeData.heardTranscript}
                </p>
              </div>
            )}

            {/* Clickable Focus Word Notes */}
            {resumeData.focusPoints.length > 0 && (
              <div className={`pt-3 border-t ${dividerClass} space-y-2`}>
                <p className="text-xs font-semibold">
                  {language === 'en' ? 'Words to revisit' : language === 'ar' ? 'كلمات للمراجعة' : 'Kata perlu dilatih kembali'}
                </p>
                <div className={`divide-y ${dividerClass}`}>
                  {resumeData.focusPoints.map((fp, i) => (
                    <div key={`${fp.word}-${i}`} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 capitalize">
                          {fp.aspect.replace(/_/g, ' ')}
                        </p>
                        <p className="text-xs text-[#4F5E56] dark:text-[#B0BFB7]">{fp.tip}</p>
                      </div>
                      {fp.word && (
                        <button
                          type="button"
                          onClick={() => speakWord(fp.word)}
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
              </div>
            )}

            {resumeData.practiceTip && (
              <p className={`pt-3 border-t ${dividerClass} text-xs text-[#0F5132] dark:text-[#8AD1A8] leading-relaxed`}>
                <strong>{language === 'en' ? 'Next drill:' : language === 'ar' ? 'نصيحة التدريب:' : 'Saran latihan:'}</strong>{' '}
                {resumeData.practiceTip}
              </p>
            )}

            {/* Audio Comparison */}
            <div className={`pt-3 border-t ${dividerClass} space-y-2.5`}>
              {resumeData.recordedUrl && (
                <div className="space-y-1">
                  <span className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    {language === 'en' ? 'My Recording' : language === 'ar' ? 'تسجيلي' : 'Rekaman Saya'}
                  </span>
                  <audio controls src={resumeData.recordedUrl} className="w-full h-9" />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => playReferenceAudio(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5132] dark:text-[#8AD1A8] hover:underline"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Compare with Qari audio' : language === 'ar' ? 'مقارنة بصوت القارئ' : 'Bandingkan dengan suara Qari'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => startQariLoopDrill(resumeData.surahNumber, resumeData.fromAyah, 3)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] px-2.5 py-1 text-xs font-semibold text-[#0F5132] dark:text-[#8AD1A8] hover:opacity-90"
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Loop Qari 3×' : language === 'ar' ? 'تكرار القارئ 3×' : 'Ulang Qari 3×'}</span>
                </button>
              </div>
            </div>

            {/* Integrated Auto Setor Khatam Form (when passing!) */}
            {resumeData.canLogKhatam ? (
              <form onSubmit={handleConfirmAutoKhatam} className={`pt-4 border-t ${dividerClass} space-y-3`}>
                <p className="text-xs font-semibold text-[#0F5132] dark:text-[#8AD1A8]">
                  {c.autoKhatamTitle}
                </p>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block mb-1 text-[#5E6E66] dark:text-[#8FA097]">{c.labelPages}</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="60"
                      value={resumeData.pagesRead}
                      onChange={(e) =>
                        setResumeData((d) => (d ? { ...d, pagesRead: Number(e.target.value) } : d))
                      }
                      className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-[#5E6E66] dark:text-[#8FA097]">Catatan</label>
                    <input
                      type="text"
                      maxLength={120}
                      value={khatamModalNote}
                      onChange={(e) => setKhatamModalNote(e.target.value)}
                      placeholder={c.logNotePlaceholder}
                      className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setResumeData(null)}
                    className="px-4 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    {c.autoKhatamLater}
                  </button>
                  <button
                    type="submit"
                    disabled={khatamModalSaving}
                    className="px-4 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26] disabled:opacity-50"
                  >
                    {c.autoKhatamSave}
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    clearHighlights();
                    setResumeData(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5"
                >
                  {language === 'en' ? 'Retry Ayah' : language === 'ar' ? 'إعادة الآية' : 'Ulangi Ayat Ini'}
                </button>
                <button
                  type="button"
                  onClick={() => setResumeData(null)}
                  className="px-4 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26]"
                >
                  {c.close}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Pop-up for Current Page OR Focused Ayah */}
      {fullscreenPopup && (
        <div
          role="dialog"
          aria-modal="true"
          className={`fixed inset-0 z-[52] flex flex-col overflow-hidden ${canvasBgClass}`}
        >
          {/* Minimal Fullscreen Pop-up Bar */}
          <div className={`shrink-0 h-14 border-b backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-2 ${headerBgClass}`}>
            <div className="min-w-0 flex items-center gap-2">
              <span className="font-semibold text-sm truncate">
                {fullscreenPopup === 'page'
                  ? `${c.pageLabel} ${mushafPage} · ${mushafPageSurahs.map((s) => s.name).join(' · ') || surahMeta.name}`
                  : isMushafMode && mushafFocusAyah
                    ? `${mushafFocusAyah.surahName} : ${mushafFocusAyah.number}`
                    : `${surahMeta.name} : ${selectedAyahNum}`}
              </span>
              <span className={`hidden sm:inline text-[11px] ${mutedTextClass}`}>
                {fullscreenPopup === 'page' ? `Juz ${mushafCurrentJuz}` : activeEngineLabel}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isMushafMode && (
                <div className="inline-flex items-center p-0.5 rounded-lg bg-black/[0.06] dark:bg-white/[0.08] text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setFullscreenPopup('page')}
                    className={`px-2 py-1 rounded-md ${
                      fullscreenPopup === 'page'
                        ? 'bg-white dark:bg-[#1A2420] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                        : mutedTextClass
                    }`}
                  >
                    {c.tabPage}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFullscreenPopup('ayah')}
                    className={`px-2 py-1 rounded-md ${
                      fullscreenPopup === 'ayah'
                        ? 'bg-white dark:bg-[#1A2420] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                        : mutedTextClass
                    }`}
                  >
                    Ayat
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setAutoScrollFollow((v) => {
                    const next = !v;
                    if (next && activeFollowKey) {
                      window.requestAnimationFrame(() => scrollToWordKey(activeFollowKey, true));
                    }
                    return next;
                  });
                }}
                aria-label="Auto-scroll"
                title={
                  language === 'en'
                    ? 'Auto-scroll follow'
                    : language === 'ar'
                      ? 'تمرير تلقائي'
                      : 'Auto-scroll ikuti bacaan'
                }
                className={`p-2 rounded-lg transition-colors ${
                  autoScrollFollow
                    ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'hover:bg-black/5 dark:hover:bg-white/5 opacity-60'
                }`}
              >
                <ArrowDownToLine className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => playReferenceAudio(false)}
                aria-label="Audio Qari"
                className={`p-2 rounded-lg transition-colors ${
                  playingQari
                    ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                {playingQari ? <Pause className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setFullscreenPopup(null)}
                aria-label={c.close}
                title={`${c.close} (Esc)`}
                className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Fullscreen Content */}
          <div
            ref={fullscreenScrollRef}
            onTouchStart={(e) => {
              swipeStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              const startX = swipeStartXRef.current;
              swipeStartXRef.current = null;
              if (startX === null) return;
              const dx = (e.changedTouches[0]?.clientX ?? startX) - startX;
              if (Math.abs(dx) < 60) return;
              if (fullscreenPopup === 'page') {
                setMushafPage((p) => (dx > 0 ? Math.min(604, p + 1) : Math.max(1, p - 1)));
              } else if (!isMushafMode) {
                goToAyahOffset(dx > 0 ? 1 : -1);
              }
            }}
            className="flex-1 overflow-y-auto px-4 sm:px-8 pt-6 pb-32"
          >
            {fullscreenPopup === 'page' ? (
              <div className="max-w-4xl mx-auto">
                <div
                  className={`rounded-2xl border px-5 sm:px-10 py-7 sm:py-9 shadow-sm ${
                    isSepia
                      ? 'border-[#C9BA9B] bg-[#F5EEDD]'
                      : isClean
                        ? 'border-[#DCE3DD] bg-[#FFFEFC]'
                        : 'border-[#D6CFC0] dark:border-[#27352E] bg-[#FFFEFA] dark:bg-[#111815]'
                  }`}
                >
                  {mushafLoading ? (
                    <div className={`py-28 flex items-center justify-center gap-2 text-sm ${mutedTextClass}`}>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{c.mushafLoading(mushafPage)}</span>
                    </div>
                  ) : (
                    <div dir="rtl" className="font-arabic text-3xl sm:text-4xl text-justify leading-[2.9] sm:leading-[3.1]">
                      {mushafAyahs.map((a, idx) => {
                        const startsSurah =
                          idx === 0 || mushafAyahs[idx - 1].surahNumber !== a.surahNumber;
                        const isNewSurahStart = a.number === 1;
                        const showBismillah = isNewSurahStart && a.surahNumber !== 1 && a.surahNumber !== 9;
                        const cleanArabic = stripLeadingBismillah(a.arabic, a.surahNumber, a.number);
                        const words = cleanArabic.split(/\s+/).filter(Boolean);
                        const wordOrdinals = buildQuranWordOrdinals(words);
                        return (
                          <React.Fragment key={`fs-${a.surahNumber}-${a.number}`}>
                            {startsSurah && isNewSurahStart && (
                              <div className="block w-full my-5 text-center space-y-2.5 select-none">
                                <div className="py-2 px-4 rounded-xl border border-[#0F5132]/25 dark:border-[#7BC49A]/25 bg-[#0F5132]/[0.06] dark:bg-[#7BC49A]/[0.08] font-arabic text-3xl text-[#0F5132] dark:text-[#8AD1A8]">
                                  سُورَةُ {a.surahArabicName || a.surahName}
                                </div>
                                {showBismillah && (
                                  <p className="font-arabic text-2xl sm:text-3xl leading-[2]">
                                    {BISMILLAH_TEXT}
                                  </p>
                                )}
                              </div>
                            )}
                            <span>
                              {words.map((word, wIdx) => {
                                if (isStandaloneWaqfToken(word)) {
                                  const { waqfs } = splitWordAndWaqf(word);
                                  return (
                                    <WaqfBadges
                                      key={`fs-${a.surahNumber}:${a.number}:wq:${wIdx}`}
                                      waqfs={waqfs}
                                      language={language}
                                    />
                                  );
                                }
                                const { base: cleanWord, waqfs: trailingWaqfs } = splitWordAndWaqf(word);
                                if (!cleanWord) {
                                  return (
                                    <WaqfBadges
                                      key={`fs-${a.surahNumber}:${a.number}:wq:${wIdx}`}
                                      waqfs={trailingWaqfs}
                                      language={language}
                                    />
                                  );
                                }
                                const wordKey = `${a.surahNumber}:${a.number}:${wIdx}`;
                                const hl = getWordHighlightStatus({
                                  surahNumber: a.surahNumber,
                                  ayahNumber: a.number,
                                  wordIndex: wordOrdinals[wIdx] ?? -1,
                                  engineResult,
                                  engineRef,
                                  nabrState,
                                  tilawaState,
                                });
                                const normWord = normalizeArabicMatch(cleanWord);
                                const geminiTip =
                                  activeEngine === 'gemini' &&
                                  normWord &&
                                  geminiFocusRef?.surahNumber === a.surahNumber &&
                                  geminiFocusRef?.ayahNumber === a.number
                                    ? geminiFocusMap[normWord]
                                    : undefined;
                                let eff: MushafWordHighlight = hl.status;
                                if (geminiTip && hl.status === 'none') eff = 'review';
                                else if (hl.status === 'none' && activeFollowKey === wordKey) eff = 'pending';
                                else if (hl.status === 'none' && followedKeys.has(wordKey)) eff = 'confirmed';
                                const tajwidRule =
                                  showTajwid && eff === 'none' ? highlightTajwidWords(cleanWord)[0]?.rule : 'normal';
                                return (
                                  <React.Fragment key={`fs-${wordKey}`}>
                                    <button
                                      ref={(el) => {
                                        fsWordElRefs.current[wordKey] = el;
                                      }}
                                      data-active-follow={activeFollowKey === wordKey ? 'true' : undefined}
                                      type="button"
                                      onClick={() => {
                                        setMushafFocusRef({ surahNumber: a.surahNumber, ayahNumber: a.number });
                                        followAyahRef.current = { surahNumber: a.surahNumber, ayahNumber: a.number };
                                        followWordCursorRef.current = -1;
                                        speakWord(cleanWord);
                                      }}
                                      className="inline p-0 m-0 bg-transparent border-0 align-baseline cursor-pointer"
                                    >
                                      <mark
                                        className={`${
                                          eff === 'none' && !hl.active ? 'bg-transparent text-inherit ' : ''
                                        }rounded-md px-0.5 transition-all duration-150 ${HIGHLIGHT_CLASS[eff]} ${
                                          hl.active ? 'nabr-active-word' : ''
                                        } ${tajwidRule && tajwidRule !== 'normal' ? `tajwid-${tajwidRule}` : ''}`}
                                      >
                                        {cleanWord}
                                      </mark>
                                    </button>
                                    {trailingWaqfs.length > 0 && (
                                      <WaqfBadges waqfs={trailingWaqfs} language={language} />
                                    )}{' '}
                                  </React.Fragment>
                                );
                              })}
                              <span className="font-arabic text-2xl text-[#A67C35] dark:text-[#DFC27D] mx-1 select-none">
                                {formatAyahMarker(a.number)}
                              </span>{' '}
                            </span>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}

                  <div className={`pt-5 mt-8 border-t ${dividerClass} flex items-center justify-between text-xs`}>
                    <button
                      type="button"
                      disabled={mushafPage <= 1}
                      onClick={() => setMushafPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 hover:text-[#0F5132] disabled:opacity-35"
                    >
                      <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                      <span>{c.prevPage}</span>
                    </button>
                    <span className="font-arabic text-xl text-[#A67C35] dark:text-[#DFC27D]">
                      {toArabicDigits(mushafPage)}
                    </span>
                    <button
                      type="button"
                      disabled={mushafPage >= 604}
                      onClick={() => setMushafPage((p) => Math.min(604, p + 1))}
                      className="inline-flex items-center gap-1 hover:text-[#0F5132] disabled:opacity-35"
                    >
                      <span>{c.nextPage}</span>
                      <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Fullscreen Single Ayah Pop-up */
              (() => {
                const targetSurahNum = isMushafMode && mushafFocusAyah ? mushafFocusAyah.surahNumber : selectedSurah;
                const targetAyahNum = isMushafMode && mushafFocusAyah ? mushafFocusAyah.number : selectedAyahNum;
                const targetArabic = isMushafMode && mushafFocusAyah
                  ? stripLeadingBismillah(mushafFocusAyah.arabic, mushafFocusAyah.surahNumber, mushafFocusAyah.number)
                  : (currentAyah?.arabic ?? '');
                const targetMeta = SURAHS.find((s) => s.number === targetSurahNum) ?? surahMeta;
                const targetWords = targetArabic.split(/\s+/).filter(Boolean);
                const targetWordOrdinals = buildQuranWordOrdinals(targetWords);
                const matchingFullAyah =
                  !isMushafMode || selectedSurah === targetSurahNum
                    ? ayahs.find((x) => x.number === targetAyahNum)
                    : undefined;

                return (
                  <div className="max-w-3xl mx-auto min-h-[65vh] flex flex-col justify-center items-center text-center gap-8 py-6">
                    <div className="space-y-1">
                      <p className="font-arabic text-3xl text-[#0F5132] dark:text-[#8AD1A8]">
                        {targetMeta.arabicName}
                      </p>
                      <p className={`text-xs font-medium ${mutedTextClass}`}>
                        QS. {targetMeta.name} : {targetAyahNum}
                      </p>
                    </div>

                    <div
                      dir="rtl"
                      className="font-arabic text-3xl sm:text-5xl leading-[2.45] sm:leading-[2.6] flex flex-wrap justify-center gap-x-3 gap-y-4"
                    >
                      {targetWords.map((word, wIdx) => {
                        if (isStandaloneWaqfToken(word)) {
                          const { waqfs } = splitWordAndWaqf(word);
                          return (
                            <span
                              key={`fsa-wq-${wIdx}`}
                              className="inline-flex items-center self-center"
                            >
                              <WaqfBadges waqfs={waqfs} language={language} />
                            </span>
                          );
                        }
                        const { base: cleanWord, waqfs: trailingWaqfs } = splitWordAndWaqf(word);
                        if (!cleanWord) {
                          return (
                            <span
                              key={`fsa-wq-${wIdx}`}
                              className="inline-flex items-center self-center"
                            >
                              <WaqfBadges waqfs={trailingWaqfs} language={language} />
                            </span>
                          );
                        }
                        const wordKey = `${targetSurahNum}:${targetAyahNum}:${wIdx}`;
                        const hl = getWordHighlightStatus({
                          surahNumber: targetSurahNum,
                          ayahNumber: targetAyahNum,
                          wordIndex: targetWordOrdinals[wIdx] ?? -1,
                          engineResult,
                          engineRef,
                          nabrState,
                          tilawaState,
                        });
                        const normWord = normalizeArabicMatch(cleanWord);
                        const geminiTip =
                          activeEngine === 'gemini' &&
                          normWord &&
                          geminiFocusRef?.surahNumber === targetSurahNum &&
                          geminiFocusRef?.ayahNumber === targetAyahNum
                            ? geminiFocusMap[normWord]
                            : undefined;
                        let eff: MushafWordHighlight = hl.status;
                        if (geminiTip && hl.status === 'none') eff = 'review';
                        else if (hl.status === 'none' && activeFollowKey === wordKey) eff = 'pending';
                        else if (hl.status === 'none' && followedKeys.has(wordKey)) eff = 'confirmed';
                        const tajwidRule =
                          showTajwid && eff === 'none' ? highlightTajwidWords(cleanWord)[0]?.rule : 'normal';
                        return (
                          <React.Fragment key={`fsa-${wordKey}`}>
                            <button
                              ref={(el) => {
                                fsWordElRefs.current[wordKey] = el;
                              }}
                              data-active-follow={activeFollowKey === wordKey ? 'true' : undefined}
                              type="button"
                              onClick={() => speakWord(cleanWord)}
                              className="cursor-pointer px-1"
                            >
                              <mark
                                className={`${
                                  eff === 'none' && !hl.active ? 'bg-transparent text-inherit ' : ''
                                }rounded-xl px-2 py-0.5 inline-block transition-all duration-150 ${HIGHLIGHT_CLASS[eff]} ${
                                  hl.active ? 'nabr-active-word' : ''
                                } ${tajwidRule && tajwidRule !== 'normal' ? `tajwid-${tajwidRule}` : ''}`}
                              >
                                {cleanWord}
                              </mark>
                            </button>
                            {trailingWaqfs.length > 0 && (
                              <span className="inline-flex items-center self-center">
                                <WaqfBadges waqfs={trailingWaqfs} language={language} />
                              </span>
                            )}
                          </React.Fragment>
                        );
                      })}
                      <span className="font-arabic text-[#A67C35] dark:text-[#DFC27D] text-3xl sm:text-4xl self-center mx-1 select-none">
                        {formatAyahMarker(targetAyahNum)}
                      </span>
                    </div>

                    {matchingFullAyah && (prefs.showLatin || prefs.showTranslation) && (
                      <div className="max-w-2xl space-y-2.5 pt-2">
                        {prefs.showLatin && (
                          <p className="text-sm sm:text-base italic text-[#0F5132] dark:text-[#8AD1A8]">
                            {matchingFullAyah.latin}
                          </p>
                        )}
                        {prefs.showTranslation && (
                          <p className="text-sm sm:text-lg leading-relaxed opacity-90">
                            {matchingFullAyah.translation}
                          </p>
                        )}
                      </div>
                    )}

                    {!isMushafMode && (
                      <div className="flex items-center gap-4 pt-2">
                        <button
                          type="button"
                          disabled={selectedAyahNum <= (ayahs[0]?.number ?? 1)}
                          onClick={() => goToAyahOffset(-1)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border ${dividerClass} text-xs font-semibold hover:border-[#0F5132]/40 disabled:opacity-35`}
                        >
                          <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                          <span>{c.prevAyah}</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectedAyahNum >= (ayahs[ayahs.length - 1]?.number ?? 1)}
                          onClick={() => goToAyahOffset(1)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border ${dividerClass} text-xs font-semibold hover:border-[#0F5132]/40 disabled:opacity-35`}
                        >
                          <span>{c.nextAyah}</span>
                          <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* User Reading History Drawer (Recently Read · Khatam Logs · Tahsin Sessions) */}
      {historyOpen && (
        <div className="fixed inset-0 z-[65] flex justify-end">
          <div
            onClick={() => setHistoryOpen(false)}
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 w-80 sm:w-96 max-w-[92vw] h-full bg-white dark:bg-[#131A17] border-s border-[#E3E9E4] dark:border-[#24302A] shadow-2xl flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#E3E9E4] dark:border-[#212C27] flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <History className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A]" />
                <span>{c.historyDrawerTitle}</span>
              </h3>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                aria-label={c.close}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-[#E3E9E4] dark:border-[#212C27]">
              <div className="grid grid-cols-3 p-1 rounded-lg bg-[#EEF2EF] dark:bg-[#19221E] text-[11px] font-semibold">
                {([
                  { id: 'recent' as const, label: c.historyTabRecent },
                  { id: 'khatam' as const, label: c.historyTabKhatam },
                  { id: 'tahsin' as const, label: c.historyTabTahsin },
                ]).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHistoryTab(t.id)}
                    className={`py-1.5 px-1 rounded-md truncate transition-colors ${
                      historyTab === t.id
                        ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                        : mutedTextClass
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 text-xs">
              {historyTab === 'recent' && (
                readingHistory.length === 0 ? (
                  <p className={`py-8 text-center ${mutedTextClass}`}>{c.historyRecentEmpty}</p>
                ) : (
                  <div className="space-y-1">
                    <div className="flex justify-end px-1 pb-1">
                      <button
                        type="button"
                        onClick={() => {
                          setReadingHistory([]);
                          saveReadingHistory([]);
                        }}
                        className={`inline-flex items-center gap-1 text-[11px] hover:text-rose-600 ${mutedTextClass}`}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{c.clearLog}</span>
                      </button>
                    </div>
                    {readingHistory.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setHasChosenStart(true);
                          jumpToSurahAyah(item.surahNumber, item.ayahNumber, {
                            mode: item.mode,
                            page: item.mushafPage,
                          });
                        }}
                        className="w-full p-3 rounded-xl border border-transparent hover:border-[#0F5132]/25 hover:bg-[#E8F1EC]/50 dark:hover:bg-[#173024]/50 flex items-center justify-between gap-2 text-start transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold truncate">
                            {item.mode === 'mushaf'
                              ? `${c.pageLabel} ${item.mushafPage} · ${item.surahName}`
                              : `QS. ${item.surahName} : ${item.ayahNumber}`}
                          </p>
                          <p className={`text-[10px] mt-0.5 ${mutedTextClass}`}>
                            {item.mode === 'mushaf' ? c.modeMushaf : item.mode === 'live' ? c.mode7 : c.mode1} ·{' '}
                            {formatRelativeTime(item.visitedAt, language)}
                          </p>
                        </div>
                        <ChevronLeft className="w-3.5 h-3.5 opacity-50 shrink-0 rtl:rotate-180" />
                      </button>
                    ))}
                  </div>
                )
              )}

              {historyTab === 'khatam' && (
                tadarusLogs.length === 0 ? (
                  <p className={`py-8 text-center ${mutedTextClass}`}>{c.logHistoryEmpty}</p>
                ) : (
                  <div className={`divide-y ${dividerClass}`}>
                    {tadarusLogs.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          setHasChosenStart(true);
                          jumpToSurahAyah(l.surahNumber, l.fromAyah);
                        }}
                        className="w-full py-3 px-2 text-start flex items-center justify-between gap-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] rounded-lg transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold truncate">
                            QS. {l.surahName} : {l.fromAyah}–{l.toAyah}
                          </p>
                          <p className={`text-[11px] tabular-nums ${mutedTextClass}`}>
                            {l.dateKey} · Juz {l.juz}
                            {l.note ? ` · ${l.note}` : ''}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-[#0F5132] dark:text-[#7BC49A] tabular-nums shrink-0">
                          +{l.pagesRead} {c.pageUnit}
                        </span>
                      </button>
                    ))}
                  </div>
                )
              )}

              {historyTab === 'tahsin' && (
                tahsinLogs.length === 0 ? (
                  <p className={`py-8 text-center ${mutedTextClass}`}>{c.historyEmpty}</p>
                ) : (
                  <div className={`divide-y ${dividerClass}`}>
                    {tahsinLogs.map((log) => (
                      <button
                        key={log.id}
                        type="button"
                        onClick={() => {
                          setHasChosenStart(true);
                          jumpToSurahAyah(log.surahNumber, log.ayahNumber);
                        }}
                        className="w-full py-3 px-2 text-start hover:bg-black/[0.03] dark:hover:bg-white/[0.04] rounded-lg transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold truncate">
                            {log.surahName} : {log.ayahNumber}
                          </span>
                          <span className="font-mono font-semibold text-[#0F5132] dark:text-[#7BC49A] tabular-nums shrink-0">
                            {log.overallScore}/100
                          </span>
                        </div>
                        <p className={`text-[11px] line-clamp-2 mt-0.5 ${mutedTextClass}`}>
                          {log.summary}
                        </p>
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Entry Quick Start / Resume Popup (Shown when entering Tadarus Studio) */}
      {startModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[65] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="font-arabic text-2xl text-[#0F5132] dark:text-[#8AD1A8] leading-none">
                  بِسْمِ اللّٰهِ
                </p>
                <h2 className="text-lg font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
                  {c.startModalTitle}
                </h2>
                <p className={`text-xs ${mutedTextClass}`}>{c.startModalSub}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setHasChosenStart(true);
                  setStartModalOpen(false);
                }}
                aria-label={c.close}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {/* 1. Resume from Setoran Khatam (or recent read fallback) */}
              <button
                type="button"
                onClick={handleStartContinue}
                className="w-full text-start rounded-2xl border border-[#0F5132]/30 bg-[#E8F1EC]/75 dark:bg-[#173024]/75 hover:border-[#0F5132] p-4 transition-colors flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-xl bg-[#0F5132] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Play className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0B3E26] dark:text-[#B8EAD0]">
                    {khatamResumeTarget?.source === 'recent'
                      ? c.startResumeRecent
                      : c.startResumeKhatam}
                  </p>
                  {khatamResumeTarget ? (
                    <p className="text-xs text-[#2B4E3C] dark:text-[#8CCAA8] mt-0.5">
                      QS. {khatamResumeTarget.surahName} : {khatamResumeTarget.ayahNumber} · {c.pageLabel}{' '}
                      {khatamResumeTarget.mushafPage}
                      {khatamResumeTarget.latestLog && (
                        <span className="block text-[11px] opacity-80 mt-0.5 tabular-nums">
                          {khatamResumeTarget.latestLog.dateKey} ·{' '}
                          {khatamResumeTarget.latestLog.surahName} {khatamResumeTarget.latestLog.fromAyah}–
                          {khatamResumeTarget.latestLog.toAyah}
                        </span>
                      )}
                    </p>
                  ) : (
                    <p className={`text-[11px] mt-0.5 ${mutedTextClass}`}>
                      {c.startResumeHintEmpty}
                    </p>
                  )}
                </div>
              </button>

              {/* 2. Start Fresh */}
              <button
                type="button"
                onClick={handleStartFresh}
                className={`w-full text-start rounded-2xl border ${dividerClass} hover:border-[#0F5132]/40 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] p-4 transition-colors flex items-start gap-3`}
              >
                <div className="w-9 h-9 rounded-xl bg-[#EEF2EF] dark:bg-[#1C2722] text-[#0F5132] dark:text-[#8AD1A8] flex items-center justify-center shrink-0 mt-0.5">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{c.startFreshTitle}</p>
                  <p className={`text-xs mt-0.5 ${mutedTextClass}`}>{c.startFreshDesc}</p>
                </div>
              </button>

              {/* 3. Random / Acak */}
              <button
                type="button"
                onClick={handleStartRandom}
                className={`w-full text-start rounded-2xl border ${dividerClass} hover:border-[#0F5132]/40 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] p-4 transition-colors flex items-start gap-3`}
              >
                <div className="w-9 h-9 rounded-xl bg-[#EEF2EF] dark:bg-[#1C2722] text-[#A67C35] dark:text-[#DFC27D] flex items-center justify-center shrink-0 mt-0.5">
                  <Shuffle className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{c.startRandomTitle}</p>
                  <p className={`text-xs mt-0.5 ${mutedTextClass}`}>{c.startRandomDesc}</p>
                </div>
              </button>
            </div>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setHasChosenStart(true);
                  setStartModalOpen(false);
                  setNavOpen(true);
                }}
                className="font-medium text-[#0F5132] dark:text-[#8AD1A8] hover:underline"
              >
                {c.startChooseOther}
              </button>
              <button
                type="button"
                onClick={() => {
                  setHasChosenStart(true);
                  setStartModalOpen(false);
                  setHistoryOpen(true);
                }}
                className={`inline-flex items-center gap-1 hover:text-[#0F5132] ${mutedTextClass}`}
              >
                <History className="w-3.5 h-3.5" />
                <span>{c.historyBtn}</span>
              </button>
            </div>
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
