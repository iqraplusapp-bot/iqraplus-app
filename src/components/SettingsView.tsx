import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Building2,
  Check,
  Copy,
  Crosshair,
  Crown,
  Database,
  Download,
  Globe,
  GraduationCap,
  HardDrive,
  Headphones,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sun,
  Target,
  Trash2,
  Type,
  Upload,
  User,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp, type AccountRole } from '../contexts/AppContext';
import { CITIES, type CityPreset } from '../lib/prayerTimes';
import { LANGUAGE_OPTIONS, STRINGS, type AppLanguage } from '../lib/i18n';
import {
  clearOfflineQuranCache,
  downloadSurahPack,
  getCachedSurahNumbers,
  getOfflineCacheStats,
  type OfflineCacheStats,
} from '../lib/quranApi';
import {
  ARABIC_SIZE_MAP,
  QARI_OPTIONS,
  saveReaderPrefs,
  useReaderPrefs,
  type QariId,
  type ReaderPrefs,
} from '../lib/readerPrefs';
import {
  clearQariAudioCache,
  downloadJuzAmmaAudio,
  getCachedAudioStats,
} from '../lib/qariAudio';
import { triggerBackupDownload, validateBackupJson, type IqraBackupPayload } from '../lib/backup';
import { usePrayerAlertsPref } from '../hooks/useReminderScheduler';
import { PWAInstallButton } from './PWAInstallButton';

const SUPPORT_EMAIL = 'iqraplusapp@gmail.com';

const JUZ_AMMA_SURAHS = Array.from({ length: 37 }, (_, i) => 78 + i);
const POPULAR_SURAHS = [1, 18, 32, 36, 55, 56, 67, 112, 113, 114];
const ALL_SURAHS = Array.from({ length: 114 }, (_, i) => i + 1);

const PRAYER_METHODS: { id: number; label: string; region: string }[] = [
  { id: 20, label: 'Kemenag RI (Standard 20°/18°)', region: 'Indonesia' },
  { id: 11, label: 'MUIS (Majlis Ugama Islam Singapura)', region: 'Singapura' },
  { id: 4, label: 'Umm al-Qura University', region: 'Makkah / Saudi Arabia' },
  { id: 3, label: 'Muslim World League (MWL)', region: 'Global / Eropa' },
  { id: 2, label: 'ISNA (Islamic Society of North America)', region: 'Amerika Utara' },
  { id: 5, label: 'Egyptian General Authority', region: 'Mesir & Afrika' },
];

interface NominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    city?: string;
    town?: string;
    county?: string;
    state?: string;
    country_code?: string;
    country?: string;
  };
}

const COPY: Record<
  AppLanguage,
  {
    subtitle: string;
    accountSection: string;
    activeRoleLabel: string;
    openKelas: string;
    xpLabel: string;
    streakLabel: string;
    placementLabel: string;
    langSection: string;
    translationLabel: string;
    translationByLang: Record<AppLanguage, string>;
    methodLabel: string;
    methodDesc: string;
    locationSection: string;
    currentLocLabel: string;
    sourceOnline: string;
    sourceOffline: string;
    gpsBtn: string;
    gpsLoading: string;
    gpsSuccess: string;
    gpsError: string;
    searchPlaceholder: string;
    searchBtn: string;
    searchEmpty: string;
    searchError: string;
    citySelected: (name: string) => string;
    quickPresetLabel: string;
    appearanceSection: string;
    themeLight: string;
    themeDark: string;
    arabicSizeTitle: string;
    arabicSizeDesc: string;
    showTranslationTitle: string;
    showTranslationDesc: string;
    showLatinTitle: string;
    showLatinDesc: string;
    qariTitle: string;
    qariDesc: string;
    pwaSection: string;
    cacheTitle: string;
    cacheDesc: string;
    clearCacheBtn: string;
    cacheCleared: string;
    aboutSection: string;
    aboutDesc: string;
    copyEmail: string;
    copiedEmail: string;
    prefsSaved: string;
  }
> = {
  id: {
    subtitle: 'Atur akun multi-tenant, bahasa & terjemahan Al-Qur\'an, lokasi jadwal sholat, tampilan baca, dan aplikasi offline.',
    accountSection: 'Akun & Mode Peran',
    activeRoleLabel: 'Mode Akun Aktif',
    openKelas: 'Kelola Kelas & Lembaga',
    xpLabel: 'Total XP',
    streakLabel: 'Konsistensi',
    placementLabel: 'Level Ta\'lim',
    langSection: 'Bahasa Aplikasi & Terjemahan Al-Qur\'an',
    translationLabel: 'Terjemahan Al-Qur\'an Aktif',
    translationByLang: {
      id: 'Terjemahan Kementerian Agama RI (Bahasa Indonesia)',
      en: 'Saheeh International (English Translation)',
      ar: 'التفسير الميسر — Bahasa Arab (RTL)',
    },
    methodLabel: 'Metode Perhitungan Waktu Sholat',
    methodDesc: 'Menyesuaikan jadwal Subuh, Isya, dan waktu sholat harian sesuai otoritas wilayah Anda.',
    locationSection: 'Lokasi & Jadwal Sholat',
    currentLocLabel: 'Lokasi Aktif Saat Ini',
    sourceOnline: 'Tersinkron Online',
    sourceOffline: 'Mode Offline',
    gpsBtn: 'Deteksi GPS',
    gpsLoading: 'Mendeteksi...',
    gpsSuccess: 'Lokasi berhasil diperbarui dari GPS.',
    gpsError: 'Izin lokasi ditolak atau tidak tersedia.',
    searchPlaceholder: 'Cari kota / kabupaten (contoh: Depok, Penang, Cairo)...',
    searchBtn: 'Cari',
    searchEmpty: 'Kota tidak ditemukan. Coba kata kunci lain.',
    searchError: 'Gagal mencari kota online. Gunakan daftar kota cepat.',
    citySelected: (name) => `Lokasi diubah ke ${name}.`,
    quickPresetLabel: 'Pilih Cepat Kota Populer',
    appearanceSection: 'Tampilan & Kenyamanan Baca',
    themeLight: 'Terang',
    themeDark: 'Gelap',
    arabicSizeTitle: 'Ukuran Huruf Arab',
    arabicSizeDesc: 'Sesuaikan kenyamanan membaca mushaf, doa harian, dan dzikir.',
    showTranslationTitle: 'Tampilkan Terjemahan',
    showTranslationDesc: 'Menampilkan arti ayat di bawah teks Arab pada mode baca.',
    showLatinTitle: 'Tampilkan Transliterasi Latin',
    showLatinDesc: 'Membantu pembaca pemula mengikuti pelafalan ayat dan doa.',
    qariTitle: 'Pilihan Qari Murottal',
    qariDesc: 'Preferensi suara qari utama untuk pembelajaran dan tadarus.',
    pwaSection: 'Aplikasi PWA & Cache Offline',
    cacheTitle: 'Cache Jadwal Sholat Harian',
    cacheDesc: 'Bersihkan cache jadwal sholat lokal jika ingin memuat ulang data terbaru dari server.',
    clearCacheBtn: 'Muat Ulang Cache',
    cacheCleared: 'Cache jadwal sholat dibersihkan.',
    aboutSection: 'Tentang iqra+',
    aboutDesc: 'Platform pembelajaran Al-Qur\'an, sarana ibadah harian, dan kelas multi-tenant bebas iklan.',
    copyEmail: 'Salin Email',
    copiedEmail: 'Email resmi iqra+ disalin.',
    prefsSaved: 'Preferensi baca disimpan.',
  },
  en: {
    subtitle: 'Configure your multi-tenant role, language & Qur\'an translation, prayer location, reading typography, and offline app.',
    accountSection: 'Account & Role Mode',
    activeRoleLabel: 'Active Account Mode',
    openKelas: 'Manage Classes & Org',
    xpLabel: 'Total XP',
    streakLabel: 'Streak',
    placementLabel: 'Ta\'lim Level',
    langSection: 'App Language & Qur\'an Translation',
    translationLabel: 'Active Qur\'an Translation',
    translationByLang: {
      id: 'Indonesian Ministry of Religious Affairs',
      en: 'Saheeh International (English)',
      ar: 'Tafsir Al-Muyassar — Arabic (RTL)',
    },
    methodLabel: 'Prayer Calculation Method',
    methodDesc: 'Adjusts Fajr, Isha, and daily prayer times to match your regional authority.',
    locationSection: 'Location & Prayer Times',
    currentLocLabel: 'Currently Active Location',
    sourceOnline: 'Synced Online',
    sourceOffline: 'Offline Mode',
    gpsBtn: 'Detect GPS',
    gpsLoading: 'Locating...',
    gpsSuccess: 'Location updated via GPS.',
    gpsError: 'Location permission denied or unavailable.',
    searchPlaceholder: 'Search city or town (e.g. London, Cairo, Surabaya)...',
    searchBtn: 'Search',
    searchEmpty: 'No matching city found. Try another query.',
    searchError: 'Unable to search cities online. Use the quick list below.',
    citySelected: (name) => `Location changed to ${name}.`,
    quickPresetLabel: 'Quick Select Popular Cities',
    appearanceSection: 'Appearance & Reading Comfort',
    themeLight: 'Light',
    themeDark: 'Dark',
    arabicSizeTitle: 'Arabic Font Size',
    arabicSizeDesc: 'Adjust readability for Mushaf, daily duas, and dzikir.',
    showTranslationTitle: 'Show Translation',
    showTranslationDesc: 'Display verse meanings beneath the Arabic text.',
    showLatinTitle: 'Show Latin Transliteration',
    showLatinDesc: 'Helps beginners follow the pronunciation of verses and duas.',
    qariTitle: 'Preferred Reciter (Qari)',
    qariDesc: 'Primary recitation voice for learning and tadarus.',
    pwaSection: 'PWA App & Offline Cache',
    cacheTitle: 'Daily Prayer Cache',
    cacheDesc: 'Clear cached prayer schedules to fetch fresh times from the server.',
    clearCacheBtn: 'Refresh Cache',
    cacheCleared: 'Prayer time cache cleared.',
    aboutSection: 'About iqra+',
    aboutDesc: 'Ad-free Qur\'an learning platform, daily worship toolkit, and multi-tenant classroom hub.',
    copyEmail: 'Copy Email',
    copiedEmail: 'Support email copied.',
    prefsSaved: 'Reading preferences saved.',
  },
  ar: {
    subtitle: 'اضبط حسابك متعدد الأدوار، واللغة والترجمة، وموقع مواقيت الصلاة، وراحة القراءة، والتطبيق دون إنترنت.',
    accountSection: 'الحساب ووضع الدور',
    activeRoleLabel: 'وضع الحساب الحالي',
    openKelas: 'إدارة الفصول والمؤسسة',
    xpLabel: 'مجموع النقاط',
    streakLabel: 'الاستمرارية',
    placementLabel: 'مستوى التعليم',
    langSection: 'لغة التطبيق وترجمة القرآن الكريم',
    translationLabel: 'الترجمة المعتمدة للقرآن',
    translationByLang: {
      id: 'ترجمة وزارة الشؤون الدينية الإندونيسية',
      en: 'ترجمة صحيح إنترناشيونال الإنجليزية',
      ar: 'التفسير الميسّر — اللغة العربية (RTL)',
    },
    methodLabel: 'طريقة حساب مواقيت الصلاة',
    methodDesc: 'تضبط وقت الفجر والعشاء وسائر الصلوات وفق الهيئة المعتمدة في منطقتك.',
    locationSection: 'الموقع ومواقيت الصلاة',
    currentLocLabel: 'الموقع النشط حالياً',
    sourceOnline: 'متصل ومحدّث',
    sourceOffline: 'وضع عدم الاتصال',
    gpsBtn: 'تحديد عبر GPS',
    gpsLoading: 'جارٍ التحديد...',
    gpsSuccess: 'تم تحديث الموقع بنجاح عبر GPS.',
    gpsError: 'تم رفض إذن الموقع أو غير متاح.',
    searchPlaceholder: 'ابحث عن مدينة (مثال: القاهرة، دبي، جاكرتا)...',
    searchBtn: 'بحث',
    searchEmpty: 'لم يتم العثور على مدينة مطابقة.',
    searchError: 'تعذر البحث عبر الإنترنت. اختر من القائمة السريعة.',
    citySelected: (name) => `تم تغيير الموقع إلى ${name}.`,
    quickPresetLabel: 'اختيار سريع للمدن الشائعة',
    appearanceSection: 'المظهر وراحة القراءة',
    themeLight: 'فاتح',
    themeDark: 'داكن',
    arabicSizeTitle: 'حجم الخط العربي',
    arabicSizeDesc: 'اضبط وضوح الخط للمصحف والأدعية والأذكار.',
    showTranslationTitle: 'إظهار الترجمة',
    showTranslationDesc: 'عرض معاني الآيات أسفل النص العربي.',
    showLatinTitle: 'إظهار النطق اللاتيني',
    showLatinDesc: 'يساعد المبتدئين على نطق الآيات والأدعية.',
    qariTitle: 'القارئ المفضّل',
    qariDesc: 'صوت التلاوة الرئيسي للتعلم والتدارس.',
    pwaSection: 'تطبيق PWA والذاكرة المؤقتة',
    cacheTitle: 'ذاكرة مواقيت الصلاة',
    cacheDesc: 'امسح الذاكرة المؤقتة لإعادة تحميل أحدث مواقيت الصلاة.',
    clearCacheBtn: 'تحديث الذاكرة',
    cacheCleared: 'تم مسح ذاكرة مواقيت الصلاة.',
    aboutSection: 'حول iqra+',
    aboutDesc: 'منصة لتعلّم القرآن الكريم وأدوات العبادة اليومية والفصول متعددة الأدوار بدون إعلانات.',
    copyEmail: 'نسخ البريد',
    copiedEmail: 'تم نسخ البريد الرسمي.',
    prefsSaved: 'تم حفظ تفضيلات القراءة.',
  },
};

export const SettingsView: React.FC = () => {
  const {
    user,
    openAuthModal,
    signInWithGoogle,
    resendVerificationEmail,
    refreshUserVerification,
    signOutUser,
    darkMode,
    toggleDarkMode,
    language,
    setLanguage,
    city,
    setCity,
    prayerSchedule,
    activeRole,
    setActiveRole,
    setView,
    xp,
    streakDays,
    placementLevel,
    isPro,
    adminProAccess,
    dailyPageTarget,
    setDailyPageTarget,
    reminderEnabled,
    reminderTime,
    setReminderConfig,
    todayPagesRead,
    bookmarks,
    toggleBookmark,
    updateBookmarkMeta,
    journals,
    saveJournal,
    tahfidzItems,
    addTahfidzItem,
    qadhaLogs,
    saveQadhaLog,
    umrohChecked,
    toggleUmrohCheck,
    showToast,
  } = useApp();

  const t = STRINGS[language];
  const s = t.settingsView;
  const c = COPY[language];

  const { prefs, updatePref: setReaderPref } = useReaderPrefs();
  const [prayerAlerts, setPrayerAlerts] = usePrayerAlertsPref();
  const [backupStatus, setBackupStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const backupInputRef = React.useRef<HTMLInputElement | null>(null);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [searchResults, setSearchResults] = useState<NominatimItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchMsg, setSearchMsg] = useState<string | null>(null);

  // Offline Surah Pack Cache state (IndexedDB)
  const [cacheStats, setCacheStats] = useState<OfflineCacheStats | null>(null);
  const [cachedSurahNums, setCachedSurahNums] = useState<Set<number>>(new Set());
  const [downloadingPack, setDownloadingPack] = useState(false);
  const [packProgress, setPackProgress] = useState<{ done: number; total: number; name: string } | null>(null);
  const [audioStats, setAudioStats] = useState<{ cached: number; total: number; allCachedCount: number } | null>(null);
  const [downloadingAudio, setDownloadingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const audioAbortRef = React.useRef<AbortController | null>(null);

  const refreshCacheStats = () => {
    getOfflineCacheStats().then(setCacheStats).catch(() => {});
    getCachedSurahNumbers()
      .then((nums) => setCachedSurahNums(new Set(nums)))
      .catch(() => {});
    getCachedAudioStats(prefs.qari).then(setAudioStats).catch(() => {});
  };

  useEffect(() => {
    refreshCacheStats();
  }, [prefs.qari]);

  useEffect(() => {
    return () => {
      audioAbortRef.current?.abort();
    };
  }, []);

  const handleDownloadJuzAmmaAudio = async () => {
    if (downloadingAudio) return;
    const ctrl = new AbortController();
    audioAbortRef.current = ctrl;
    setDownloadingAudio(true);
    setAudioProgress({ done: 0, total: audioStats?.total ?? 564, label: '' });
    const res = await downloadJuzAmmaAudio(
      prefs.qari,
      (done, total, label) => setAudioProgress({ done, total, label }),
      ctrl.signal
    );
    setDownloadingAudio(false);
    setAudioProgress(null);
    audioAbortRef.current = null;
    refreshCacheStats();
    if (res.aborted) {
      showToast(
        language === 'en'
          ? 'Audio download paused. Saved ayahs remain cached.'
          : language === 'ar'
            ? 'تم إيقاف تحميل الصوت. الآيات المحملة محفوظة.'
            : 'Unduhan audio dihentikan. Ayat yang sudah terunduh tetap tersimpan.'
      );
    } else {
      showToast(
        language === 'en'
          ? `Audio cached: ${res.ok} ayahs${res.failed > 0 ? `, ${res.failed} failed` : ''}.`
          : language === 'ar'
            ? `تم حفظ صوت ${res.ok} آية${res.failed > 0 ? `، وفشل ${res.failed}` : ''}.`
            : `Audio offline tersimpan: ${res.ok} ayat${res.failed > 0 ? `, ${res.failed} gagal` : ''}.`
      );
    }
  };

  const handleClearAudioCache = async () => {
    audioAbortRef.current?.abort();
    await clearQariAudioCache();
    refreshCacheStats();
    showToast(
      language === 'en'
        ? 'Offline Qari audio cache cleared.'
        : language === 'ar'
          ? 'تم مسح ذاكرة صوت القارئ.'
          : 'Cache audio Qari offline dibersihkan.'
    );
  };

  const handleDownloadPack = async (label: string, surahNumbers: number[]) => {
    if (downloadingPack) return;
    setDownloadingPack(true);
    setPackProgress({ done: 0, total: surahNumbers.length, name: '' });
    const res = await downloadSurahPack(surahNumbers, (done, total, name) => {
      setPackProgress({ done, total, name });
    });
    setDownloadingPack(false);
    setPackProgress(null);
    refreshCacheStats();
    const msg =
      language === 'en'
        ? `${label}: ${res.ok} surahs saved offline${res.failed > 0 ? `, ${res.failed} failed` : ''}.`
        : language === 'ar'
          ? `${label}: تم حفظ ${res.ok} سورة دون إنترنت${res.failed > 0 ? `، وفشل ${res.failed}` : ''}.`
          : `${label}: ${res.ok} surah tersimpan offline${res.failed > 0 ? `, ${res.failed} gagal` : ''}.`;
    showToast(msg);
  };

  const handleClearSurahCache = async () => {
    await clearOfflineQuranCache();
    refreshCacheStats();
    showToast(
      language === 'en'
        ? 'Offline surah cache cleared.'
        : language === 'ar'
          ? 'تم مسح ذاكرة السور المحلية.'
          : 'Cache surah offline dibersihkan.'
    );
  };

  const handleToggleReminder = async () => {
    const next = !reminderEnabled;
    if (next && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore permission prompt errors
      }
    }
    setReminderConfig(next, reminderTime);
    showToast(
      next
        ? language === 'en'
          ? `Local reminder set for ${reminderTime}.`
          : language === 'ar'
            ? `تم تفعيل التذكير المحلي الساعة ${reminderTime}.`
            : `Pengingat lokal aktif pukul ${reminderTime}.`
        : language === 'en'
          ? 'Local reminder turned off.'
          : language === 'ar'
            ? 'تم إيقاف التذكير المحلي.'
            : 'Pengingat lokal dinonaktifkan.'
    );
  };

  const handleTogglePrayerAlerts = async () => {
    const next = !prayerAlerts;
    if (next && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore permission prompt errors
      }
    }
    setPrayerAlerts(next);
    showToast(
      next
        ? language === 'en'
          ? '5 daily prayer time alerts enabled while the app is open.'
          : language === 'ar'
            ? 'تم تفعيل تنبيهات الصلوات الخمس أثناء فتح التطبيق.'
            : 'Notifikasi 5 waktu sholat aktif selama aplikasi dibuka.'
        : language === 'en'
          ? 'Prayer time alerts turned off.'
          : language === 'ar'
            ? 'تم إيقاف تنبيهات أوقات الصلاة.'
            : 'Notifikasi waktu sholat dinonaktifkan.'
    );
  };

  const handleExportBackup = () => {
    const payload: IqraBackupPayload = {
      app: 'iqra+',
      version: 1,
      exportedAt: new Date().toISOString(),
      bookmarks,
      journals,
      tahfidzItems,
      qadhaLogs,
      umrohChecked,
      readerPrefs: prefs,
      dailyPageTarget,
      reminderEnabled,
      reminderTime,
      prayerAlertsEnabled: prayerAlerts,
    };
    const filename = triggerBackupDownload(payload);
    const msg =
      language === 'en'
        ? `Backup exported: ${filename}`
        : language === 'ar'
          ? `تم تصدير النسخة الاحتياطية: ${filename}`
          : `Backup diunduh: ${filename}`;
    setBackupStatus({ ok: true, text: msg });
    showToast(msg);
  };

  const handleImportBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoringBackup(true);
    setBackupStatus(null);
    try {
      const text = await file.text();
      const validated = validateBackupJson(text);
      if (!validated.ok) {
        const errMsg =
          language === 'en'
            ? 'Invalid or unsupported backup file (expected iqra+ v1 JSON).'
            : language === 'ar'
              ? 'ملف النسخة الاحتياطية غير صالح أو غير مدعوم.'
              : 'File backup tidak valid atau format versi tidak didukung.';
        setBackupStatus({ ok: false, text: errMsg });
        showToast(errMsg);
        return;
      }

      const data = validated.data;
      const existingBmIds = new Set(bookmarks.map((b) => b.id));
      for (const bm of data.bookmarks) {
        if (existingBmIds.has(bm.id)) {
          await updateBookmarkMeta(bm.id, {
            folder: bm.folder,
            note: bm.note,
            label: bm.label,
          });
        } else {
          await toggleBookmark(bm.surahNumber, bm.surahName, bm.ayahNumber, {
            folder: bm.folder,
            note: bm.note,
          });
        }
      }

      const existingJournalIds = new Set(journals.map((j) => j.id));
      for (const jn of data.journals) {
        await saveJournal(
          {
            surahNumber: jn.surahNumber,
            surahName: jn.surahName,
            ayahNumber: jn.ayahNumber,
            title: jn.title,
            mood: jn.mood,
            reflection: jn.reflection,
            ...(jn.actionStep ? { actionStep: jn.actionStep } : {}),
          },
          existingJournalIds.has(jn.id) ? jn.id : undefined
        );
      }

      const existingTfIds = new Set(tahfidzItems.map((it) => it.id));
      for (const tf of data.tahfidzItems) {
        if (!existingTfIds.has(tf.id)) {
          await addTahfidzItem(tf.surahNumber, tf.surahName, tf.ayahNumber);
        }
      }

      for (const [dateKey, entry] of Object.entries(data.qadhaLogs)) {
        await saveQadhaLog(dateKey, entry.status, entry.note);
      }

      const existingUmroh = new Set(umrohChecked);
      for (const uId of data.umrohChecked) {
        if (!existingUmroh.has(uId)) {
          await toggleUmrohCheck(uId);
        }
      }

      if (data.readerPrefs) {
        saveReaderPrefs({
          arabicSize: data.readerPrefs.arabicSize ?? prefs.arabicSize,
          showTranslation:
            typeof data.readerPrefs.showTranslation === 'boolean'
              ? data.readerPrefs.showTranslation
              : prefs.showTranslation,
          showLatin:
            typeof data.readerPrefs.showLatin === 'boolean'
              ? data.readerPrefs.showLatin
              : prefs.showLatin,
          qari: data.readerPrefs.qari ?? prefs.qari,
          autoPlayNext:
            typeof data.readerPrefs.autoPlayNext === 'boolean'
              ? data.readerPrefs.autoPlayNext
              : prefs.autoPlayNext,
        });
      }
      if (typeof data.dailyPageTarget === 'number') {
        setDailyPageTarget(data.dailyPageTarget);
      }
      if (typeof data.reminderEnabled === 'boolean' || typeof data.reminderTime === 'string') {
        setReminderConfig(
          typeof data.reminderEnabled === 'boolean' ? data.reminderEnabled : reminderEnabled,
          typeof data.reminderTime === 'string' ? data.reminderTime : reminderTime
        );
      }
      if (typeof data.prayerAlertsEnabled === 'boolean') {
        setPrayerAlerts(data.prayerAlertsEnabled);
      }

      const okMsg =
        language === 'en'
          ? `Restored: ${data.bookmarks.length} bookmarks, ${data.journals.length} journals, ${data.tahfidzItems.length} Tahfidz items.`
          : language === 'ar'
            ? `تمت الاستعادة: ${data.bookmarks.length} علامة، ${data.journals.length} تدوينة، ${data.tahfidzItems.length} عنصر حفظ.`
            : `Berhasil dipulihkan: ${data.bookmarks.length} penanda, ${data.journals.length} jurnal, ${data.tahfidzItems.length} item Tahfidz.`;
      setBackupStatus({ ok: true, text: okMsg });
      showToast(okMsg);
    } catch {
      const errMsg =
        language === 'en'
          ? 'Could not read backup file.'
          : language === 'ar'
            ? 'تعذّرت قراءة ملف النسخة الاحتياطية.'
            : 'Gagal membaca file backup.';
      setBackupStatus({ ok: false, text: errMsg });
      showToast(errMsg);
    } finally {
      setRestoringBackup(false);
    }
  };

  const updatePref = <K extends keyof ReaderPrefs>(key: K, value: ReaderPrefs[K]) => {
    setReaderPref(key, value);
    showToast(c.prefsSaved);
  };

  const roleOptions: {
    id: AccountRole;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tint: string;
  }[] = [
    { id: 'santri', label: t.roleLabels.santri, icon: GraduationCap, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300' },
    { id: 'guru', label: t.roleLabels.guru, icon: Users, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
    { id: 'institusi', label: t.roleLabels.institusi, icon: Building2, tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
    { id: 'orangtua', label: t.roleLabels.orangtua, icon: UserCheck, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
  ];

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      showToast(c.gpsError);
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let detectedName = 'Lokasi GPS';
        let countryCode = city.country || 'ID';
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10&accept-language=${language}`
          );
          if (res.ok) {
            const data = (await res.json()) as { address?: NominatimItem['address'] };
            detectedName =
              data.address?.city ||
              data.address?.town ||
              data.address?.county ||
              data.address?.state ||
              detectedName;
            if (data.address?.country_code) {
              countryCode = data.address.country_code.toUpperCase();
            }
          }
        } catch {
          // keep fallback label
        }
        const newCity: CityPreset = {
          name: detectedName,
          country: countryCode,
          lat,
          lng,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta',
          method: city.method,
        };
        setCity(newCity);
        setGpsLoading(false);
        showToast(c.gpsSuccess);
      },
      () => {
        setGpsLoading(false);
        showToast(c.gpsError);
      },
      { timeout: 10000 }
    );
  };

  const handleSearchCity = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = cityQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSearchMsg(null);
    setSearchResults([]);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(q)}&accept-language=${language}`
      );
      if (!res.ok) throw new Error('HTTP');
      const items = (await res.json()) as NominatimItem[];
      if (items.length === 0) {
        setSearchMsg(c.searchEmpty);
      } else {
        setSearchResults(items);
      }
    } catch {
      setSearchMsg(c.searchError);
    } finally {
      setSearching(false);
    }
  };

  const pickSearchResult = (item: NominatimItem) => {
    const shortName =
      item.address?.city ||
      item.address?.town ||
      item.address?.county ||
      item.display_name.split(',')[0] ||
      'Kota';
    const cc = item.address?.country_code?.toUpperCase() || 'ID';
    const autoMethod = cc === 'SG' ? 11 : cc === 'SA' ? 4 : cc === 'ID' ? 20 : city.method;
    setCity({
      name: shortName,
      country: cc,
      lat: Number(item.lat),
      lng: Number(item.lon),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta',
      method: autoMethod,
    });
    setSearchResults([]);
    setCityQuery('');
    showToast(c.citySelected(shortName));
  };

  const handleClearPrayerCache = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('iqraplus_prayer_')) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }
    // Re-trigger fetchPrayerTimes by assigning a fresh object reference
    setCity({ ...city });
    showToast(c.cacheCleared);
  };

  const currentMethodMeta = PRAYER_METHODS.find((m) => m.id === city.method) ?? PRAYER_METHODS[0];

  return (
    <div className="max-w-4xl space-y-6 pb-10">
      {/* Header Lockup */}
      <div className="flex items-start gap-4">
        <img
          src="/icon.svg"
          alt="iqra+"
          className="w-12 h-12 rounded-2xl shadow-sm shrink-0"
        />
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">{s.eyebrow}</p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            {s.heading}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#5E6E66] dark:text-[#8FA097] max-w-2xl leading-relaxed">
            {c.subtitle}
          </p>
        </div>
      </div>

      {/* 1. Akun & Mode Peran Multi-Tenant */}
      <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
            {c.accountSection}
          </h2>
          <button
            onClick={() => setView('kelas')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:underline"
          >
            <span>{c.openKelas}</span>
            <ArrowRight className={`w-3.5 h-3.5 ${language === 'ar' ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {user ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-[#E8F1EC] dark:bg-[#173024] flex items-center justify-center text-[#0F5132] dark:text-[#7BC49A] shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
                    {user.displayName || s.defaultUser}
                  </p>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] truncate">{user.email}</p>
                </div>
              </div>
              <button
                onClick={signOutUser}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{s.signOut}</span>
              </button>
            </div>

            {!user.emailVerified && (
              <div className="rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  {language === 'en'
                    ? 'Verify your email address to enable full cloud sync across devices.'
                    : language === 'ar'
                      ? 'يرجى تأكيد بريدك الإلكتروني لتفعيل المزامنة السحابية الكاملة عبر أجهزتك.'
                      : 'Verifikasi email Anda agar sinkronisasi cloud lintas perangkat aktif sepenuhnya.'}
                </p>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={resendVerificationEmail}
                    className="px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#0D1210] text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 dark:hover:bg-amber-900/40 transition-colors"
                  >
                    {language === 'en' ? 'Resend' : language === 'ar' ? 'إعادة إرسال' : 'Kirim Ulang'}
                  </button>
                  <button
                    onClick={() => refreshUserVerification()}
                    className="px-3 py-1.5 rounded-xl bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 transition-colors"
                  >
                    {language === 'en' ? 'I Have Verified' : language === 'ar' ? 'تم التأكيد' : 'Sudah Verifikasi'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-4">
            <p className="text-xs sm:text-sm text-[#4F5E56] dark:text-[#9FB0A7] leading-relaxed max-w-2xl">
              {s.syncDesc}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => openAuthModal('signin')}
                className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-xs sm:text-sm font-semibold hover:bg-[#0B3E26] transition-colors whitespace-nowrap"
              >
                {language === 'en' ? 'Sign In' : language === 'ar' ? 'تسجيل الدخول' : 'Masuk'}
              </button>
              <button
                onClick={() => openAuthModal('signup')}
                className="px-5 py-2.5 rounded-xl border border-[#0F5132] dark:border-[#4E9F72] text-[#0F5132] dark:text-[#8AD1A8] bg-white dark:bg-[#0D1210] text-xs sm:text-sm font-semibold hover:bg-[#0F5132]/8 transition-colors whitespace-nowrap"
              >
                {language === 'en' ? 'Create Account' : language === 'ar' ? 'إنشاء حساب' : 'Daftar Akun'}
              </button>
              <button
                onClick={signInWithGoogle}
                className="px-4 py-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] text-xs sm:text-sm font-medium text-[#314038] dark:text-[#C4D3CB] hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
              >
                {s.signInGoogle}
              </button>
            </div>
          </div>
        )}

        {/* Active Role Switcher */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[#5E6E66] dark:text-[#8FA097]">{c.activeRoleLabel}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {roleOptions.map((opt) => {
              const Icon = opt.icon;
              const active = activeRole === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setActiveRole(opt.id)}
                  className={`flex items-center gap-2.5 p-3 rounded-2xl border text-start transition-colors ${
                    active
                      ? 'border-[#0F5132] bg-[#E8F1EC] dark:border-[#7BC49A] dark:bg-[#173024]'
                      : 'border-[#DCE3DD] dark:border-[#24302A] hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${opt.tint}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className={`text-xs font-semibold truncate flex-1 ${active ? 'text-[#0F5132] dark:text-[#8AD1A8]' : 'text-[#314038] dark:text-[#C4D3CB]'}`}>
                    {opt.label}
                  </span>
                  {active && <Check className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Account Compact Summary */}
        <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#E6ECE7] dark:border-[#1E2823]">
          <div>
            <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.xpLabel}</p>
            <p className="font-mono text-lg font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">{xp}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.streakLabel}</p>
            <p className="font-mono text-lg font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{streakDays}d</p>
          </div>
          <div>
            <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.placementLabel}</p>
            <p className="font-mono text-lg font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
              {placementLevel ? `Jilid ${placementLevel}` : '—'}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Bahasa Aplikasi & Terjemahan Al-Qur'an */}
      <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.langSection}</h2>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{s.langDesc}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.code;
            return (
              <button
                key={opt.code}
                onClick={() => setLanguage(opt.code)}
                className={`p-3.5 rounded-2xl border text-start transition-colors flex items-center justify-between gap-2 ${
                  active
                    ? 'border-[#0F5132] bg-[#E8F1EC] dark:border-[#7BC49A] dark:bg-[#173024]'
                    : 'border-[#DCE3DD] dark:border-[#24302A] hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                }`}
              >
                <div>
                  <p className={`text-sm font-semibold ${active ? 'text-[#0F5132] dark:text-[#8AD1A8]' : 'text-[#17211C] dark:text-[#EEF2EE]'}`}>
                    {opt.label}
                  </p>
                  <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] mt-0.5">
                    {opt.code.toUpperCase()} {opt.code === 'ar' ? '· RTL' : '· LTR'}
                  </p>
                </div>
                {active && <Check className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />}
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-4 flex items-start gap-3">
          <BookOpen className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#5E6E66] dark:text-[#8FA097]">{c.translationLabel}</p>
            <p className="text-xs sm:text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE] mt-0.5">
              {c.translationByLang[language]}
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-[#E6ECE7] dark:border-[#1E2823] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="max-w-md">
            <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">{c.methodLabel}</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.methodDesc}</p>
          </div>
          <select
            value={city.method}
            onChange={(e) => {
              const method = Number(e.target.value);
              setCity({ ...city, method });
              showToast(c.prefsSaved);
            }}
            className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-xs sm:text-sm font-medium"
          >
            {PRAYER_METHODS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} — {m.region}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* 3. Lokasi, GPS & Pencarian Kota Online */}
      <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.locationSection}</h2>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{s.cityDesc}</p>
            </div>
          </div>

          <button
            onClick={handleDetectGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26] disabled:opacity-60 transition-colors shrink-0"
          >
            <Crosshair className={`w-3.5 h-3.5 ${gpsLoading ? 'animate-spin' : ''}`} />
            <span>{gpsLoading ? c.gpsLoading : c.gpsBtn}</span>
          </button>
        </div>

        {/* Active City Info Box */}
        <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.currentLocLabel}</p>
            <p className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              {city.name} <span className="text-xs font-normal text-[#5E6E66] dark:text-[#8FA097]">({city.country})</span>
            </p>
            <p className="text-[11px] font-mono tabular-nums text-[#5E6E66] dark:text-[#8FA097] mt-0.5">
              {city.lat.toFixed(4)}, {city.lng.toFixed(4)} · {currentMethodMeta.label}
            </p>
          </div>
          <span
            className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg ${
              prayerSchedule?.source === 'online'
                ? 'bg-[#E8F1EC] text-[#0F5132] dark:bg-[#173024] dark:text-[#8AD1A8]'
                : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            {prayerSchedule?.source === 'online' ? c.sourceOnline : c.sourceOffline}
          </span>
        </div>

        {/* Online City Search (OpenStreetMap Nominatim) */}
        <div className="space-y-2.5">
          <form onSubmit={handleSearchCity} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6A7A72] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder={c.searchPlaceholder}
                className="w-full ps-9 pe-3 py-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] text-xs sm:text-sm focus:outline-none focus:border-[#0F5132] dark:focus:border-[#7BC49A]"
              />
            </div>
            <button
              type="submit"
              disabled={searching || cityQuery.trim().length < 2}
              className="px-4 py-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs sm:text-sm font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04] disabled:opacity-50 transition-colors shrink-0"
            >
              {searching ? '...' : c.searchBtn}
            </button>
          </form>

          {searchMsg && (
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] px-1">{searchMsg}</p>
          )}

          {searchResults.length > 0 && (
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] divide-y divide-[#E6ECE7] dark:divide-[#1E2823] overflow-hidden">
              {searchResults.map((item) => (
                <button
                  key={item.place_id}
                  onClick={() => pickSearchResult(item)}
                  className="w-full px-4 py-2.5 text-start hover:bg-[#E8F1EC]/60 dark:hover:bg-[#173024]/60 transition-colors flex items-center justify-between gap-3"
                >
                  <span className="text-xs sm:text-sm text-[#17211C] dark:text-[#EEF2EE] truncate">
                    {item.display_name}
                  </span>
                  <span className="text-[11px] font-mono text-[#5E6E66] dark:text-[#8FA097] shrink-0">
                    {Number(item.lat).toFixed(2)}, {Number(item.lon).toFixed(2)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick City Presets */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#5E6E66] dark:text-[#8FA097]">{c.quickPresetLabel}</p>
          <div className="flex flex-wrap gap-2">
            {CITIES.map((preset) => {
              const active = city.name === preset.name;
              return (
                <button
                  key={preset.name}
                  onClick={() => {
                    setCity(preset);
                    showToast(c.citySelected(preset.name));
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors border ${
                    active
                      ? 'border-[#0F5132] bg-[#E8F1EC] text-[#0F5132] dark:border-[#7BC49A] dark:bg-[#173024] dark:text-[#8AD1A8]'
                      : 'border-[#DCE3DD] dark:border-[#24302A] text-[#314038] dark:text-[#C4D3CB] hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Tampilan, Tema & Kenyamanan Baca */}
      <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 divide-y divide-[#E6ECE7] dark:divide-[#1E2823]">
        <div className="pb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 flex items-center justify-center shrink-0">
              {darkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </span>
            <div>
              <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.appearanceSection}</h2>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{s.themeDesc}</p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E]">
            <button
              onClick={() => darkMode && toggleDarkMode()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                !darkMode ? 'bg-white text-[#0F5132] shadow-xs' : 'text-[#8FA097]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{c.themeLight}</span>
            </button>
            <button
              onClick={() => !darkMode && toggleDarkMode()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                darkMode ? 'bg-[#0D1210] text-[#7BC49A] shadow-xs' : 'text-[#5E6E66]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>{c.themeDark}</span>
            </button>
          </div>
        </div>

        {/* Arabic Font Size + Live Preview */}
        <div className="py-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Type className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
              <div>
                <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">{c.arabicSizeTitle}</p>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.arabicSizeDesc}</p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E]">
              {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
                <button
                  key={sz}
                  onClick={() => updatePref('arabicSize', sz)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    prefs.arabicSize === sz
                      ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                      : 'text-[#5E6E66] dark:text-[#8FA097]'
                  }`}
                >
                  {ARABIC_SIZE_MAP[sz][language]}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-2xl bg-[#FFFEFA] dark:bg-[#19221E] border border-[#E6ECE7] dark:border-[#24302A] px-4 py-3 text-center space-y-1">
            <p dir="rtl" className={`font-arabic leading-[2] text-[#17211C] dark:text-[#EEF2EE] ${ARABIC_SIZE_MAP[prefs.arabicSize].cls}`}>
              بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
            </p>
            {prefs.showLatin && (
              <p className="text-xs italic text-[#0F5132] dark:text-[#8AD1A8]">Bismillāhir-raḥmānir-raḥīm</p>
            )}
            {prefs.showTranslation && (
              <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
                {language === 'en'
                  ? 'In the name of Allah, the Entirely Merciful, the Especially Merciful.'
                  : language === 'ar'
                    ? 'بسم الله الذي وسعت رحمته كل شيء.'
                    : 'Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.'}
              </p>
            )}
          </div>
        </div>

        {/* Translation & Latin Toggles */}
        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">{c.showTranslationTitle}</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.showTranslationDesc}</p>
          </div>
          <button
            role="switch"
            aria-checked={prefs.showTranslation}
            onClick={() => updatePref('showTranslation', !prefs.showTranslation)}
            className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
              prefs.showTranslation ? 'bg-[#0F5132]' : 'bg-[#CBD4CE] dark:bg-[#2F3D36]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                prefs.showTranslation ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">{c.showLatinTitle}</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.showLatinDesc}</p>
          </div>
          <button
            role="switch"
            aria-checked={prefs.showLatin}
            onClick={() => updatePref('showLatin', !prefs.showLatin)}
            className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
              prefs.showLatin ? 'bg-[#0F5132]' : 'bg-[#CBD4CE] dark:bg-[#2F3D36]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                prefs.showLatin ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Preferred Qari & Auto-play Next */}
        <div className="py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Headphones className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
            <div>
              <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">{c.qariTitle}</p>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.qariDesc}</p>
            </div>
          </div>
          <select
            value={prefs.qari}
            onChange={(e) => updatePref('qari', e.target.value as QariId)}
            className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-xs sm:text-sm font-medium"
          >
            {QARI_OPTIONS.map((q) => (
              <option key={q.id} value={q.id}>
                {q.name} — {q.style[language]}
              </option>
            ))}
          </select>
        </div>

        <div className="pt-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">
              {language === 'en'
                ? 'Auto-play next ayah'
                : language === 'ar'
                  ? 'تشغيل الآية التالية تلقائياً'
                  : 'Lanjut otomatis ke ayat berikutnya'}
            </p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
              {language === 'en'
                ? 'Continuously advance recitation in the Tadarus Mushaf studio.'
                : language === 'ar'
                  ? 'الانتقال تلقائياً إلى الآية التالية في استوديو التدارس.'
                  : 'Otomatis memutar ayat selanjutnya saat murattal selesai di Tadarus.'}
            </p>
          </div>
          <button
            role="switch"
            aria-checked={prefs.autoPlayNext}
            onClick={() => updatePref('autoPlayNext', !prefs.autoPlayNext)}
            className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
              prefs.autoPlayNext ? 'bg-[#0F5132]' : 'bg-[#CBD4CE] dark:bg-[#2F3D36]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                prefs.autoPlayNext ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* 5. Target Harian & Pengingat Belajar */}
      {(() => {
        const dc =
          language === 'en'
            ? {
                title: 'Daily Target & Study Reminder',
                desc: 'Set a daily page target and local browser reminder to keep your streak consistent.',
                targetLabel: 'Daily page target',
                todayShort: `pg (today: ${todayPagesRead.toFixed(1)})`,
                reminderTitle: 'Local Daily Reminder',
                reminderDesc: 'Stored on this device',
              }
            : language === 'ar'
              ? {
                  title: 'الهدف اليومي والتذكير',
                  desc: 'حدد عدد الصفحات اليومي وتذكير المتصفح المحلي للحفاظ على استمرارية السلسلة.',
                  targetLabel: 'الهدف اليومي للصفحات',
                  todayShort: `ص (اليوم: ${todayPagesRead.toFixed(1)})`,
                  reminderTitle: 'تذكير يومي محلي',
                  reminderDesc: 'محفوظ على هذا الجهاز',
                }
              : {
                  title: 'Target Harian & Pengingat Belajar',
                  desc: 'Atur target halaman harian dan pengingat lokal browser untuk menjaga konsistensi streak.',
                  targetLabel: 'Target halaman / hari',
                  todayShort: `hlm (hari ini: ${todayPagesRead.toFixed(1)})`,
                  reminderTitle: 'Pengingat Harian Lokal',
                  reminderDesc: 'Disimpan di perangkat ini',
                };
        return (
          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <Target className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{dc.title}</h2>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{dc.desc}</p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 items-center">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#17211C] dark:text-[#EEF2EE]">{dc.targetLabel}</span>
                  <span className="font-mono font-semibold text-[#0F5132] dark:text-[#7BC49A] tabular-nums">
                    {dailyPageTarget} {dc.todayShort}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={dailyPageTarget}
                  onChange={(e) => setDailyPageTarget(Number(e.target.value))}
                  className="w-full accent-[#0F5132]"
                />
              </div>

              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Bell className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">{dc.reminderTitle}</p>
                    <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{dc.reminderDesc}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderConfig(reminderEnabled, e.target.value)}
                    className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-2 py-1 text-xs font-mono"
                  />
                  <button
                    role="switch"
                    aria-checked={reminderEnabled}
                    onClick={handleToggleReminder}
                    className={`w-10 h-5.5 rounded-full transition-colors p-0.5 shrink-0 ${
                      reminderEnabled ? 'bg-[#0F5132]' : 'bg-[#CBD4CE] dark:bg-[#2F3D36]'
                    }`}
                  >
                    <span
                      className={`block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform ${
                        reminderEnabled ? 'translate-x-4.5 rtl:-translate-x-4.5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* 5 Prayer Time Alerts Toggle */}
            <div className="pt-3 border-t border-[#E6ECE7] dark:border-[#1E2823] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">
                    {language === 'en'
                      ? '5 Daily Prayer Time Alerts'
                      : language === 'ar'
                        ? 'تنبيهات الصلوات الخمس'
                        : 'Notifikasi 5 Waktu Sholat'}
                  </p>
                  <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    {language === 'en'
                      ? `In-app banner & browser notification for ${city.name} while open.`
                      : language === 'ar'
                        ? `تنبيه داخل التطبيق وإشعار المتصفح لمواقيت ${city.name} أثناء الفتح.`
                        : `Banner dalam aplikasi & notifikasi browser untuk ${city.name} selama aplikasi terbuka.`}
                  </p>
                </div>
              </div>
              <button
                role="switch"
                aria-checked={prayerAlerts}
                onClick={handleTogglePrayerAlerts}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                  prayerAlerts ? 'bg-[#0F5132]' : 'bg-[#CBD4CE] dark:bg-[#2F3D36]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    prayerAlerts ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </section>
        );
      })()}

      {/* 6. Cache Surah Offline (IndexedDB) & Juz Amma Download Manager */}
      {(() => {
        const juzAmmaCached = JUZ_AMMA_SURAHS.filter((n) => cachedSurahNums.has(n)).length;
        const popularCached = POPULAR_SURAHS.filter((n) => cachedSurahNums.has(n)).length;
        const allCached = ALL_SURAHS.filter((n) => cachedSurahNums.has(n)).length;
        const oc =
          language === 'en'
            ? {
                title: 'Offline Surah Packs (IndexedDB)',
                desc: 'Download Juz Amma or surah packs so Tadarus, Tahfidz, and Tafhim work smoothly without internet.',
                clear: 'Clear Cache',
                cachedLabel: 'Cached Surahs',
                tafsirLabel: 'Tafsir',
                pagesLabel: 'Pages',
                bundledLabel: 'Bundled',
                juzAmmaBtn: "Juz 'Amma (78–114)",
                popularBtn: 'Popular Surahs (10)',
                allBtn: 'All 114 Surahs',
                packJuzAmma: "Juz 'Amma",
                packPopular: 'Popular Surahs',
                packAll: "Full Qur'an",
                downloading: 'Downloading',
                readyBadge: 'Ready Offline',
              }
            : language === 'ar'
              ? {
                  title: 'حزم السور دون إنترنت (IndexedDB)',
                  desc: 'حمّل جزء عم أو حزم السور ليعمل التدارس والحفظ والتفهيم بسلاسة دون اتصال بالإنترنت.',
                  clear: 'مسح الذاكرة',
                  cachedLabel: 'السور المحفوظة',
                  tafsirLabel: 'التفسير',
                  pagesLabel: 'الصفحات',
                  bundledLabel: 'مدمج',
                  juzAmmaBtn: 'جزء عم (٧٨–١١٤)',
                  popularBtn: 'سور مختارة (١٠)',
                  allBtn: 'كل السور (١١٤)',
                  packJuzAmma: 'جزء عم',
                  packPopular: 'سور مختارة',
                  packAll: 'المصحف كاملاً',
                  downloading: 'جارٍ التحميل',
                  readyBadge: 'جاهز دون إنترنت',
                }
              : {
                  title: 'Cache Surah Offline (IndexedDB)',
                  desc: 'Unduh paket Juz Amma atau surah pilihan agar Tadarus, Tahfidz, dan Tafhim tetap lancar tanpa internet.',
                  clear: 'Hapus Cache',
                  cachedLabel: 'Surah di Cache',
                  tafsirLabel: 'Tafsir',
                  pagesLabel: 'Halaman',
                  bundledLabel: 'Bawaan',
                  juzAmmaBtn: "Juz 'Amma (78–114)",
                  popularBtn: 'Surah Populer (10)',
                  allBtn: 'Semua 114 Surah',
                  packJuzAmma: "Juz 'Amma",
                  packPopular: 'Surah Pilihan',
                  packAll: "Al-Qur'an Lengkap",
                  downloading: 'Mengunduh',
                  readyBadge: 'Siap Offline',
                };

        const packs = [
          {
            id: 'juzamma',
            label: oc.juzAmmaBtn,
            packName: oc.packJuzAmma,
            surahs: JUZ_AMMA_SURAHS,
            cached: juzAmmaCached,
            primary: true,
          },
          {
            id: 'popular',
            label: oc.popularBtn,
            packName: oc.packPopular,
            surahs: POPULAR_SURAHS,
            cached: popularCached,
            primary: false,
          },
          {
            id: 'all',
            label: oc.allBtn,
            packName: oc.packAll,
            surahs: ALL_SURAHS,
            cached: allCached,
            primary: false,
          },
        ];

        return (
          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <HardDrive className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{oc.title}</h2>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{oc.desc}</p>
                </div>
              </div>

              <button
                onClick={handleClearSurahCache}
                disabled={downloadingPack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{oc.clear}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-3">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{oc.cachedLabel}</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                  {cacheStats?.surahCount ?? 0}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-3">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{oc.tafsirLabel}</p>
                <p className="font-mono text-lg font-semibold tabular-nums">{cacheStats?.tafsirCount ?? 0}</p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-3">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{oc.pagesLabel}</p>
                <p className="font-mono text-lg font-semibold tabular-nums">{cacheStats?.pageCount ?? 0}</p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-3">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{oc.bundledLabel}</p>
                <p className="font-mono text-lg font-semibold tabular-nums">{cacheStats?.bundledCount ?? 0}</p>
              </div>
            </div>

            {/* Per-pack download manager cards */}
            <div className="grid sm:grid-cols-3 gap-3">
              {packs.map((pack) => {
                const total = pack.surahs.length;
                const pct = Math.min(100, Math.round((pack.cached / total) * 100));
                const done = pack.cached >= total;
                return (
                  <div
                    key={pack.id}
                    className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1512] p-3.5 space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">{pack.label}</p>
                        <span
                          className={`text-[10px] font-mono tabular-nums font-semibold ${
                            done ? 'text-emerald-700 dark:text-emerald-300' : 'text-[#5E6E66] dark:text-[#8FA097]'
                          }`}
                        >
                          {pack.cached}/{total}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#E5EBE6] dark:bg-[#1E2823] overflow-hidden">
                        <div
                          className={`h-full transition-all ${done ? 'bg-emerald-600' : 'bg-[#0F5132] dark:bg-[#4E9F72]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    <button
                      disabled={downloadingPack}
                      onClick={() => handleDownloadPack(pack.packName, pack.surahs)}
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 ${
                        done
                          ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                          : pack.primary
                            ? 'bg-[#0F5132] text-white hover:bg-[#0B3E26]'
                            : 'border border-[#0F5132]/40 dark:border-[#4E9F72]/50 text-[#0F5132] dark:text-[#8AD1A8] hover:bg-[#0F5132]/8'
                      }`}
                    >
                      {downloadingPack ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : done ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>{done ? oc.readyBadge : pack.packName}</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {packProgress && (
              <div className="space-y-1.5 pt-1">
                <div className="h-2 rounded-full bg-[#E9EEEA] dark:bg-[#1E2823] overflow-hidden">
                  <div
                    className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all"
                    style={{ width: `${Math.round((packProgress.done / Math.max(1, packProgress.total)) * 100)}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                  {oc.downloading} {packProgress.done}/{packProgress.total}
                  {packProgress.name ? ` · ${packProgress.name}` : ''}
                </p>
              </div>
            )}

            {/* Offline Qari MP3 Audio Cache (Juz 'Amma 78-114) */}
            {(() => {
              const aTotal = audioStats?.total ?? 564;
              const aCached = audioStats?.cached ?? 0;
              const aPct = Math.min(100, Math.round((aCached / Math.max(1, aTotal)) * 100));
              const aDone = aCached >= aTotal && aTotal > 0;
              const activeQariLabel = QARI_OPTIONS.find((q) => q.id === prefs.qari)?.name ?? prefs.qari;
              const ac =
                language === 'en'
                  ? {
                      title: "Offline Qari Audio — Juz 'Amma (78–114)",
                      desc: `Cache MP3 recitations for ${activeQariLabel} in browser storage so Juz 'Amma plays offline.`,
                      download: 'Download Audio',
                      stop: 'Pause',
                      clear: 'Clear Audio',
                      ready: 'Ready Offline',
                      ayahsUnit: 'ayahs',
                    }
                  : language === 'ar'
                    ? {
                        title: 'صوت القارئ دون إنترنت — جزء عم (٧٨–١١٤)',
                        desc: `احفظ تلاوات ${activeQariLabel} بصيغة MP3 في المتصفح لتعمل دون اتصال.`,
                        download: 'تحميل الصوت',
                        stop: 'إيقاف مؤقت',
                        clear: 'مسح الصوت',
                        ready: 'جاهز دون إنترنت',
                        ayahsUnit: 'آية',
                      }
                    : {
                        title: "Audio Qari Offline — Juz 'Amma (78–114)",
                        desc: `Simpan MP3 murottal ${activeQariLabel} ke cache browser agar dapat diputar tanpa internet.`,
                        download: 'Unduh Audio',
                        stop: 'Jeda',
                        clear: 'Hapus Audio',
                        ready: 'Siap Offline',
                        ayahsUnit: 'ayat',
                      };
              return (
                <div className="pt-4 border-t border-[#E3E9E4] dark:border-[#212C27] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center shrink-0">
                        <Headphones className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{ac.title}</h3>
                        <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{ac.desc}</p>
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                      {aCached}/{aTotal} {ac.ayahsUnit}
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-[#E5EBE6] dark:bg-[#1E2823] overflow-hidden">
                    <div
                      className={`h-full transition-all ${aDone ? 'bg-emerald-600' : 'bg-[#0F5132] dark:bg-[#4E9F72]'}`}
                      style={{ width: `${aPct}%` }}
                    />
                  </div>

                  {audioProgress && (
                    <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                      {oc.downloading} {audioProgress.done}/{audioProgress.total}
                      {audioProgress.label ? ` · ${audioProgress.label}` : ''}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {downloadingAudio ? (
                      <button
                        type="button"
                        onClick={() => audioAbortRef.current?.abort()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500 text-amber-800 dark:text-amber-300 text-xs font-semibold"
                      >
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{ac.stop}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleDownloadJuzAmmaAudio}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                          aDone
                            ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                            : 'bg-[#0F5132] text-white hover:bg-[#0B3E26]'
                        }`}
                      >
                        {aDone ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                        <span>{aDone ? ac.ready : ac.download}</span>
                      </button>
                    )}

                    {(audioStats?.allCachedCount ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAudioCache}
                        disabled={downloadingAudio}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{ac.clear}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </section>
        );
      })()}

      {/* 7. Paket & Mesin Tahsin AI (Free vs Pro) */}
      {(() => {
        const pc =
          language === 'en'
            ? {
                title: 'Plan & AI Tahsin Engine',
                statusPrefix: 'Current account tier:',
                proStatus: 'Pro (Nabr Live Active)',
                freeStatus: 'Free (Quran Lab Free Forever)',
                contactBtn: 'Contact for Pro',
                freeCardTitle: 'Free — Forever',
                freeCardDesc:
                  'Quran Lab TajweedFormer (on-device) + post-take AI Tutor, full offline 114 surahs, and multi-tenant classrooms.',
                proCardTitle: 'Pro — Nabr Live Streaming',
                proCardDesc:
                  'Real-time word-by-word evaluation via encrypted WebSocket. Activated server-side (cannot be altered in browser).',
              }
            : language === 'ar'
              ? {
                  title: 'الخطة ومحرك التحسين الذكي',
                  statusPrefix: 'حالة الحساب الحالية:',
                  proStatus: 'Pro (Nabr Live مفعل)',
                  freeStatus: 'مجاني (Quran Lab مجاني دائماً)',
                  contactBtn: 'تواصل لترقية Pro',
                  freeCardTitle: 'مجاني — دائماً',
                  freeCardDesc:
                    'Quran Lab TajweedFormer على الجهاز + مدرس ذكي بعد التلاوة، جميع السور الـ ١١٤ دون إنترنت، والفصول المتعددة.',
                  proCardTitle: 'Pro — بث Nabr المباشر',
                  proCardDesc:
                    'تقييم فوري كلمة بكلمة عبر اتصال WebSocket مشفر. يُفعل من الخادم فقط.',
                }
              : {
                  title: 'Paket & Mesin Tahsin AI',
                  statusPrefix: 'Status akun saat ini:',
                  proStatus: 'Pro (Nabr Live Aktif)',
                  freeStatus: 'Gratis (Quran Lab Selamanya Gratis)',
                  contactBtn: 'Hubungi untuk Pro',
                  freeCardTitle: 'Gratis — Selamanya',
                  freeCardDesc:
                    'Quran Lab TajweedFormer (on-device) + AI Tutor pasca-bacaan, seluruh 114 surah offline, dan kelas multi-tenant.',
                  proCardTitle: 'Pro — Nabr Live Streaming',
                  proCardDesc:
                    'Penilaian realtime kata-demi-kata via WebSocket terenkripsi. Diaktifkan dari sisi server (tidak dapat diubah di browser).',
                };
        return (
          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Crown className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{pc.title}</h2>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                    {pc.statusPrefix}{' '}
                    <strong className="text-[#0F5132] dark:text-[#7BC49A]">
                      {isPro ? pc.proStatus : pc.freeStatus}
                    </strong>
                  </p>
                  {adminProAccess && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                      <ShieldCheck className="w-3 h-3" />
                      <span>Pro Testing Access: Active</span>
                    </span>
                  )}
                </div>
              </div>
              {!isPro && (
                <a
                  href={`mailto:${SUPPORT_EMAIL}?subject=Aktivasi%20iqra%2B%20Pro%20(Nabr%20Live)`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26]"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{pc.contactBtn}</span>
                </a>
              )}
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-4 space-y-1">
                <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">{pc.freeCardTitle}</p>
                <p className="text-[#4F5E56] dark:text-[#9FB0A7]">{pc.freeCardDesc}</p>
              </div>
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] p-4 space-y-1">
                <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">{pc.proCardTitle}</p>
                <p className="text-[#4F5E56] dark:text-[#9FB0A7]">{pc.proCardDesc}</p>
              </div>
            </div>
          </section>
        );
      })()}

      {/* 8. Backup & Pulihkan Data Pribadi (JSON) */}
      {(() => {
        const bc =
          language === 'en'
            ? {
                title: 'Personal Data Backup (JSON)',
                desc: 'Export bookmarks, journals, Tahfidz queue, Qadha logs, Umroh checklist, and reader preferences, or restore from a saved file.',
                exportBtn: 'Export JSON',
                importBtn: restoringBackup ? 'Restoring…' : 'Restore JSON',
                summary: `${bookmarks.length} bookmarks · ${journals.length} journals · ${tahfidzItems.length} Tahfidz · ${Object.keys(qadhaLogs).length} Qadha`,
              }
            : language === 'ar'
              ? {
                  title: 'النسخ الاحتياطي والاستعادة (JSON)',
                  desc: 'صدّر العلامات والتدوينات وقائمة التحفيظ وسجلات القضاء وقائمة العمرة وتفضيلات القراءة، أو استعدها من ملف محفوظ.',
                  exportBtn: 'تصدير JSON',
                  importBtn: restoringBackup ? 'جارٍ الاستعادة…' : 'استعادة JSON',
                  summary: `${bookmarks.length} علامة · ${journals.length} تدوينة · ${tahfidzItems.length} حفظ · ${Object.keys(qadhaLogs).length} قضاء`,
                }
              : {
                  title: 'Backup & Pulihkan Data Pribadi (JSON)',
                  desc: 'Ekspor penanda ayat, jurnal, antrean Tahfidz, log Qadha, daftar Umroh, dan preferensi baca, atau pulihkan dari file JSON.',
                  exportBtn: 'Ekspor JSON',
                  importBtn: restoringBackup ? 'Memulihkan…' : 'Pulihkan JSON',
                  summary: `${bookmarks.length} penanda · ${journals.length} jurnal · ${tahfidzItems.length} Tahfidz · ${Object.keys(qadhaLogs).length} Qadha`,
                };
        return (
          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 flex items-center justify-center shrink-0">
                  <Database className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{bc.title}</h2>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{bc.desc}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{bc.exportBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={restoringBackup}
                  onClick={() => backupInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/[0.04] dark:hover:bg-white/[0.04] disabled:opacity-50 transition-colors"
                >
                  {restoringBackup ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{bc.importBtn}</span>
                </button>
                <input
                  ref={backupInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handleImportBackupFile}
                />
              </div>
            </div>

            <p className="text-[11px] font-mono text-[#5E6E66] dark:text-[#8FA097] tabular-nums">{bc.summary}</p>

            {backupStatus && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                  backupStatus.ok
                    ? 'bg-[#E8F1EC] dark:bg-[#173024] border-[#C6DDD0] dark:border-[#264A38] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300'
                }`}
              >
                {backupStatus.text}
              </div>
            )}
          </section>
        );
      })()}

      {/* 9. Aplikasi PWA, Cache & Tentang iqra+ */}
      <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 divide-y divide-[#E6ECE7] dark:divide-[#1E2823]">
        <div className="pb-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.pwaSection}</h2>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{s.pwaDesc}</p>
            </div>
          </div>
          <PWAInstallButton compact />
        </div>

        <div className="py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">{c.cacheTitle}</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.cacheDesc}</p>
          </div>
          <button
            onClick={handleClearPrayerCache}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{c.clearCacheBtn}</span>
          </button>
        </div>

        <div className="pt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-lg">
            <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.aboutSection}</p>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] leading-relaxed">{c.aboutDesc}</p>
            <p className="text-[11px] font-mono text-[#5E6E66] dark:text-[#8FA097] inline-flex items-center gap-1.5 pt-0.5">
              <Mail className="w-3.5 h-3.5" />
              <span>{SUPPORT_EMAIL}</span>
            </p>
          </div>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(SUPPORT_EMAIL);
              showToast(c.copiedEmail);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold hover:bg-[#D7E8DE] dark:hover:bg-[#1E402F] transition-colors shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{c.copyEmail}</span>
          </button>
        </div>
      </section>
    </div>
  );
};
