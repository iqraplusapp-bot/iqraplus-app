import React, { useEffect, useMemo, useState } from 'react';
import { Copy, RotateCcw, CheckCircle2, Trash2, MapPin, Loader2 } from 'lucide-react';
import { useApp, type IbadahTool } from '../contexts/AppContext';
import type { AppLanguage } from '../lib/i18n';
import {
  CITIES,
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  getHijriDisplay,
  getNextRamadhanCountdown,
} from '../lib/prayerTimes';
import {
  DOA_CATEGORIES,
  DOA_LIST,
  DZIKIR_ITEMS,
  HADITH_QUIZ_BANK,
  JENAZAH_STAGES,
  PRAYER_GUIDES,
  THAWAF_LAP_PRAYERS,
  UMROH_ARABIC_PHRASES,
  UMROH_CHECKLIST,
  UMROH_PROHIBITIONS,
  UMROH_STEPS,
  UMROH_ZIARAH,
  type PrayerGuideStep,
} from '../data/worshipData';

const KAABA_HERO = '/src/assets/images/card_kaaba_horizon_1798388944837.jpg';

const TOOL_LABELS: Record<AppLanguage, Record<IbadahTool, string>> = {
  id: {
    jadwal: 'Jadwal Sholat',
    kiblat: 'Arah Kiblat',
    sholat: 'Panduan Sholat',
    doa: 'Doa Harian',
    dzikir: 'Dzikir & Tasbih',
    hadits: 'Kuis Hadits',
    ramadhan: 'Ramadhan & Qadha',
    umroh: 'Panduan Umroh',
    jenazah: 'Jenazah',
  },
  en: {
    jadwal: 'Prayer Times',
    kiblat: 'Qibla',
    sholat: 'Prayer Guide',
    doa: 'Daily Duas',
    dzikir: 'Dhikr & Tasbih',
    hadits: 'Hadith Quiz',
    ramadhan: 'Ramadan & Qadha',
    umroh: 'Umrah Guide',
    jenazah: 'Janazah',
  },
  ar: {
    jadwal: 'مواقيت الصلاة',
    kiblat: 'القبلة',
    sholat: 'دليل الصلاة',
    doa: 'الأدعية اليومية',
    dzikir: 'الأذكار والتسبيح',
    hadits: 'اختبار الحديث',
    ramadhan: 'رمضان والقضاء',
    umroh: 'دليل العمرة',
    jenazah: 'الجنازة',
  },
};

const PRAYER_NAMES: Record<AppLanguage, Record<string, string>> = {
  id: { Imsak: 'Imsak', Subuh: 'Subuh', Terbit: 'Terbit', Dzuhur: 'Dzuhur', Ashar: 'Ashar', Maghrib: 'Maghrib', Isya: 'Isya' },
  en: { Imsak: 'Imsak', Subuh: 'Fajr', Terbit: 'Sunrise', Dzuhur: 'Dhuhr', Ashar: 'Asr', Maghrib: 'Maghrib', Isya: 'Isha' },
  ar: { Imsak: 'الإمساك', Subuh: 'الفجر', Terbit: 'الشروق', Dzuhur: 'الظهر', Ashar: 'العصر', Maghrib: 'المغرب', Isya: 'العشاء' },
};

const COPY: Record<
  AppLanguage,
  {
    eyebrow: string;
    heading: string;
    prayerTitle: (city: string) => string;
    gpsAria: string;
    gpsUnsupported: string;
    gpsCityName: string;
    gpsUpdated: string;
    gpsDenied: string;
    liveMakkah: string;
    liveMadinah: string;
    heroAlt: string;
    qiblaTitle: (city: string) => string;
    qiblaMeta: (deg: string, km: string) => string;
    north: string;
    south: string;
    east: string;
    west: string;
    sensorStop: string;
    sensorStart: string;
    refreshGps: string;
    qiblaNote: string;
    doaCopied: string;
    copyDuaAria: string;
    allLabel: string;
    targetPrefix: string;
    tapToCount: string;
    reset: string;
    dzikirListTitle: string;
    narratedBy: string;
    topicLabel: string;
    questionLabel: string;
    askHadithAi: string;
    hadithAiErr: string;
    nextQuestion: string;
    seeScore: string;
    quizDoneTitle: string;
    pointsUnit: string;
    playAgain: string;
    leaderboardTitle: string;
    leaderboardEmpty: string;
    ramadhanCountdownTitle: string;
    daysUnit: string;
    estimateLabel: string;
    todayHijriLabel: (d: string) => string;
    qadhaTitle: string;
    qadhaSummary: (sched: number, done: number) => string;
    qadhaDuplicate: string;
    qadhaAdded: string;
    qadhaNotePh: string;
    qadhaScheduleBtn: string;
    qadhaDone: string;
    qadhaMarkDone: string;
    deleteAria: string;
    umrohTabs: Record<'manasik' | 'counter' | 'ziarah' | 'persiapan', string>;
    stepLabel: (n: number) => string;
    thawafTitle: string;
    thawafPrayer: (lap: number) => string;
    plusLap: string;
    saiTitle: string;
    saiStart: string;
    saiOdd: string;
    saiEven: string;
    plusTrack: string;
    checklistTitle: string;
    prohibitionsTitle: string;
    dictTitle: string;
    emergencyPrefix: string;
    emergencyBody: string;
    stageLabel: (n: number) => string;
  }
> = {
  id: {
    eyebrow: 'Panduan Ibadah',
    heading: 'Sarana Ibadah & Amalan Harian',
    prayerTitle: (city) => `Jadwal Sholat — ${city}`,
    gpsAria: 'Deteksi lokasi GPS',
    gpsUnsupported: 'GPS tidak didukung di browser ini.',
    gpsCityName: 'Lokasi GPS',
    gpsUpdated: 'Lokasi diperbarui dari GPS.',
    gpsDenied: 'Izin lokasi ditolak. Pilih kota secara manual.',
    liveMakkah: 'Waktu Langsung · Masjidil Haram, Makkah',
    liveMadinah: 'Waktu Langsung · Masjid Nabawi, Madinah',
    heroAlt: 'Pelataran masjid saat fajar',
    qiblaTitle: (city) => `Kompas Kiblat — ${city}`,
    qiblaMeta: (deg, km) => `Azimut ${deg}° · Jarak ke Ka'bah ${km} km`,
    north: 'U',
    south: 'S',
    east: 'T',
    west: 'B',
    sensorStop: 'Hentikan Sensor',
    sensorStart: 'Aktifkan Sensor Kompas',
    refreshGps: 'Perbarui GPS',
    qiblaNote: 'Pada perangkat desktop tanpa magnetometer, jarum menunjukkan sudut kiblat relatif terhadap arah Utara geografis.',
    doaCopied: 'Doa disalin.',
    copyDuaAria: 'Salin doa',
    allLabel: 'Semua',
    targetPrefix: 'Target',
    tapToCount: 'Ketuk untuk hitung',
    reset: 'Reset',
    dzikirListTitle: 'Daftar Dzikir Pagi & Petang',
    narratedBy: 'HR.',
    topicLabel: 'Topik',
    questionLabel: 'Soal',
    askHadithAi: 'Tanya Hikmah Hadits (AI)',
    hadithAiErr: 'Gagal memuat penjelasan hadits.',
    nextQuestion: 'Soal Berikutnya',
    seeScore: 'Lihat Skor',
    quizDoneTitle: 'Kuis Selesai',
    pointsUnit: 'Poin',
    playAgain: 'Main Lagi',
    leaderboardTitle: 'Papan Peringkat',
    leaderboardEmpty: 'Masuk atau daftar akun untuk menyimpan skor dan melihat peringkat pembelajar lainnya.',
    ramadhanCountdownTitle: 'Hitung Mundur 1 Ramadhan',
    daysUnit: 'hari',
    estimateLabel: 'Perkiraan:',
    todayHijriLabel: (d) => `Hari ini: ${d} (acuan kalender Hijriyah)`,
    qadhaTitle: 'Kalkulator & Jadwal Qadha Puasa',
    qadhaSummary: (sched, done) => `Validasi anti-duplikat per tanggal. Tersisa ${sched} jadwal · ${done} lunas.`,
    qadhaDuplicate: 'Tanggal tersebut sudah tercatat di jadwal Qadha.',
    qadhaAdded: 'Jadwal Qadha ditambahkan.',
    qadhaNotePh: 'Catatan (opsional)',
    qadhaScheduleBtn: 'Jadwalkan',
    qadhaDone: 'Lunas',
    qadhaMarkDone: 'Tandai Lunas',
    deleteAria: 'Hapus',
    umrohTabs: { manasik: 'Manasik', counter: "Thawaf & Sa'i", ziarah: 'Ziarah', persiapan: 'Persiapan' },
    stepLabel: (n) => `Langkah 0${n}`,
    thawafTitle: 'Counter Thawaf (1–7 Putaran)',
    thawafPrayer: (lap) => `Doa putaran ${lap}:`,
    plusLap: '+1 Putaran',
    saiTitle: "Counter Sa'i (Shafa–Marwah)",
    saiStart: 'Mulai dari Bukit Shafa menuju Marwah.',
    saiOdd: 'Lintasan ganjil: Shafa → Marwah',
    saiEven: 'Lintasan genap: Marwah → Shafa',
    plusTrack: '+1 Lintasan',
    checklistTitle: 'Checklist Perlengkapan',
    prohibitionsTitle: 'Larangan Ihram',
    dictTitle: 'Kamus Arab Harian',
    emergencyPrefix: 'Kontak Darurat Jamaah:',
    emergencyBody: 'KJRI Jeddah Hotline Perlindungan WNI: +966 503 609 667 · Ambulans Arab Saudi: 997.',
    stageLabel: (n) => `Tahap 0${n}`,
  },
  en: {
    eyebrow: 'Worship Guide',
    heading: 'Daily Worship & Practice',
    prayerTitle: (city) => `Prayer Times — ${city}`,
    gpsAria: 'Detect GPS location',
    gpsUnsupported: 'GPS is not supported in this browser.',
    gpsCityName: 'GPS Location',
    gpsUpdated: 'Location updated from GPS.',
    gpsDenied: 'Location permission denied. Choose a city manually.',
    liveMakkah: 'Live Time · Masjid al-Haram, Makkah',
    liveMadinah: 'Live Time · Masjid an-Nabawi, Madinah',
    heroAlt: 'Mosque courtyard at dawn',
    qiblaTitle: (city) => `Qibla Compass — ${city}`,
    qiblaMeta: (deg, km) => `Bearing ${deg}° · Distance to Kaaba ${km} km`,
    north: 'N',
    south: 'S',
    east: 'E',
    west: 'W',
    sensorStop: 'Stop Sensor',
    sensorStart: 'Enable Compass Sensor',
    refreshGps: 'Update GPS',
    qiblaNote: 'On desktop devices without a magnetometer, the needle shows the Qibla angle relative to true North.',
    doaCopied: 'Dua copied.',
    copyDuaAria: 'Copy dua',
    allLabel: 'All',
    targetPrefix: 'Target',
    tapToCount: 'Tap to count',
    reset: 'Reset',
    dzikirListTitle: 'Morning & Evening Dhikr List',
    narratedBy: 'Narrated by',
    topicLabel: 'Topic',
    questionLabel: 'Question',
    askHadithAi: 'Ask Hadith Wisdom (AI)',
    hadithAiErr: 'Could not load hadith explanation.',
    nextQuestion: 'Next Question',
    seeScore: 'View Score',
    quizDoneTitle: 'Quiz Complete',
    pointsUnit: 'Points',
    playAgain: 'Play Again',
    leaderboardTitle: 'Leaderboard',
    leaderboardEmpty: 'Sign in or create an account to save your scores and view learner rankings.',
    ramadhanCountdownTitle: 'Countdown to 1 Ramadan',
    daysUnit: 'days',
    estimateLabel: 'Estimated:',
    todayHijriLabel: (d) => `Today: ${d} (Hijri calendar reference)`,
    qadhaTitle: 'Qadha Fasting Planner',
    qadhaSummary: (sched, done) => `Duplicate-safe per date. ${sched} scheduled · ${done} completed.`,
    qadhaDuplicate: 'This date is already recorded in your Qadha schedule.',
    qadhaAdded: 'Qadha fasting date added.',
    qadhaNotePh: 'Note (optional)',
    qadhaScheduleBtn: 'Schedule',
    qadhaDone: 'Completed',
    qadhaMarkDone: 'Mark Done',
    deleteAria: 'Delete',
    umrohTabs: { manasik: 'Rituals', counter: "Tawaf & Sa'i", ziarah: 'Sites', persiapan: 'Prep' },
    stepLabel: (n) => `Step 0${n}`,
    thawafTitle: 'Tawaf Counter (1–7 Circuits)',
    thawafPrayer: (lap) => `Circuit ${lap} prayer:`,
    plusLap: '+1 Circuit',
    saiTitle: "Sa'i Counter (Safa–Marwah)",
    saiStart: 'Begin from Mount Safa heading to Marwah.',
    saiOdd: 'Odd lap: Safa → Marwah',
    saiEven: 'Even lap: Marwah → Safa',
    plusTrack: '+1 Lap',
    checklistTitle: 'Packing Checklist',
    prohibitionsTitle: 'Ihram Restrictions',
    dictTitle: 'Daily Arabic Phrases',
    emergencyPrefix: 'Pilgrim Emergency Contacts:',
    emergencyBody: 'Indonesian Consulate Jeddah Hotline: +966 503 609 667 · Saudi Ambulance: 997.',
    stageLabel: (n) => `Stage 0${n}`,
  },
  ar: {
    eyebrow: 'دليل العبادات',
    heading: 'العبادات والأعمال اليومية',
    prayerTitle: (city) => `مواقيت الصلاة — ${city}`,
    gpsAria: 'تحديد الموقع عبر GPS',
    gpsUnsupported: 'نظام GPS غير مدعوم في هذا المتصفح.',
    gpsCityName: 'موقع GPS',
    gpsUpdated: 'تم تحديث الموقع من GPS.',
    gpsDenied: 'تم رفض إذن الموقع. اختر المدينة يدوياً.',
    liveMakkah: 'الوقت المباشر · المسجد الحرام، مكة',
    liveMadinah: 'الوقت المباشر · المسجد النبوي، المدينة',
    heroAlt: 'ساحة المسجد عند الفجر',
    qiblaTitle: (city) => `بوصلة القبلة — ${city}`,
    qiblaMeta: (deg, km) => `الاتجاه ${deg}° · المسافة إلى الكعبة ${km} كم`,
    north: 'ش',
    south: 'ج',
    east: 'ق',
    west: 'غ',
    sensorStop: 'إيقاف المستشعر',
    sensorStart: 'تفعيل مستشعر البوصلة',
    refreshGps: 'تحديث GPS',
    qiblaNote: 'على أجهزة الحاسوب دون مستشعر مغناطيسي، يشير المؤشر إلى زاوية القبلة نسبةً إلى الشمال الجغرافي.',
    doaCopied: 'تم نسخ الدعاء.',
    copyDuaAria: 'نسخ الدعاء',
    allLabel: 'الكل',
    targetPrefix: 'الهدف',
    tapToCount: 'اضغط للعد',
    reset: 'إعادة',
    dzikirListTitle: 'قائمة أذكار الصباح والمساء',
    narratedBy: 'رواه',
    topicLabel: 'الموضوع',
    questionLabel: 'سؤال',
    askHadithAi: 'اسأل عن حكمة الحديث (AI)',
    hadithAiErr: 'تعذر تحميل شرح الحديث.',
    nextQuestion: 'السؤال التالي',
    seeScore: 'عرض النتيجة',
    quizDoneTitle: 'اكتمل الاختبار',
    pointsUnit: 'نقطة',
    playAgain: 'إعادة اللعب',
    leaderboardTitle: 'لوحة المتصدرين',
    leaderboardEmpty: 'سجّل الدخول لحفظ نتائجك ومتابعة ترتيب المتعلمين.',
    ramadhanCountdownTitle: 'العد التنازلي لأول رمضان',
    daysUnit: 'يوم',
    estimateLabel: 'التقدير:',
    todayHijriLabel: (d) => `اليوم: ${d} (مرجع التقويم الهجري)`,
    qadhaTitle: 'جدول قضاء الصيام',
    qadhaSummary: (sched, done) => `منع التكرار لكل تاريخ. المتبقي ${sched} · المكتمل ${done}.`,
    qadhaDuplicate: 'هذا التاريخ مسجّل مسبقاً في جدول القضاء.',
    qadhaAdded: 'تمت إضافة يوم القضاء.',
    qadhaNotePh: 'ملاحظة (اختياري)',
    qadhaScheduleBtn: 'جدولة',
    qadhaDone: 'مكتمل',
    qadhaMarkDone: 'تحديد كمكتمل',
    deleteAria: 'حذف',
    umrohTabs: { manasik: 'المناسك', counter: 'الطواف والسعي', ziarah: 'المعالم', persiapan: 'التحضير' },
    stepLabel: (n) => `الخطوة 0${n}`,
    thawafTitle: 'عدّاد الطواف (١–٧ أشواط)',
    thawafPrayer: (lap) => `دعاء الشوط ${lap}:`,
    plusLap: '+1 شوط',
    saiTitle: 'عدّاد السعي (الصفا والمروة)',
    saiStart: 'ابدأ من جبل الصفا متجهاً إلى المروة.',
    saiOdd: 'شوط فردي: الصفا ← المروة',
    saiEven: 'شوط زوجي: المروة ← الصفا',
    plusTrack: '+1 شوط',
    checklistTitle: 'قائمة المستلزمات',
    prohibitionsTitle: 'محظورات الإحرام',
    dictTitle: 'عبارات عربية يومية',
    emergencyPrefix: 'أرقام الطوارئ للحجاج:',
    emergencyBody: 'الخط الساخن للقنصلية الإندونيسية بجدة: 667 609 503 966+ · الإسعاف السعودي: 997.',
    stageLabel: (n) => `المرحلة 0${n}`,
  },
};

const TOOL_ORDER: IbadahTool[] = [
  'jadwal',
  'kiblat',
  'sholat',
  'doa',
  'dzikir',
  'hadits',
  'ramadhan',
  'umroh',
  'jenazah',
];

const PostureIcon: React.FC<{ posture: PrayerGuideStep['postureKey'] }> = ({ posture }) => (
  <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0 text-[#0F5132] dark:text-[#7BC49A]" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    {posture === 'standing' && (
      <>
        <circle cx="32" cy="14" r="5" />
        <path d="M32 20v20M26 26l6 4 6-4M27 56l5-16 5 16" />
      </>
    )}
    {posture === 'takbir' && (
      <>
        <circle cx="32" cy="14" r="5" />
        <path d="M32 20v20M22 18l4 8h12l4-8M27 56l5-16 5 16" />
      </>
    )}
    {posture === 'ruku' && (
      <>
        <circle cx="48" cy="24" r="5" />
        <path d="M43 27H22v28M30 27v14l-6 1" />
      </>
    )}
    {posture === 'sujud' && (
      <>
        <circle cx="49" cy="46" r="4" />
        <path d="M12 52h42M16 52l8-16 14 4 8 10M40 52v-6" />
      </>
    )}
    {posture === 'sitting' && (
      <>
        <circle cx="28" cy="18" r="5" />
        <path d="M28 24v18h18M20 52h28M28 42l-8 10" />
      </>
    )}
    {posture === 'salam' && (
      <>
        <circle cx="32" cy="18" r="5" />
        <path d="M32 24v18h16M22 52h28M16 18h6M42 18h6" />
      </>
    )}
  </svg>
);

export const IbadahView: React.FC = () => {
  const {
    ibadahTool,
    setIbadahTool,
    city,
    setCity,
    prayerSchedule,
    qadhaLogs,
    saveQadhaLog,
    deleteQadhaLog,
    umrohChecked,
    toggleUmrohCheck,
    saveTasbihLog,
    saveQuizScore,
    leaderboard,
    language,
    showToast,
  } = useApp();

  const c = COPY[language];
  const localeStr = language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'id-ID';

  // Live clocks
  const [clocks, setClocks] = useState({ makkah: '--:--', madinah: '--:--' });
  useEffect(() => {
    const tick = () => {
      try {
        const fmt = new Intl.DateTimeFormat(localeStr, { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
        const t = fmt.format(new Date());
        setClocks({ makkah: t, madinah: t });
      } catch {
        setClocks({ makkah: '--:--', madinah: '--:--' });
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [localeStr]);

  // Qibla sensor state
  const [heading, setHeading] = useState(0);
  const [sensorActive, setSensorActive] = useState(false);
  const qiblaBearing = calculateQiblaBearing(city.lat, city.lng);
  const kaabaKm = calculateDistanceToKaabaKm(city.lat, city.lng);

  useEffect(() => {
    if (!sensorActive) return;
    const handler = (e: DeviceOrientationEvent) => {
      const alpha = typeof e.alpha === 'number' ? e.alpha : 0;
      setHeading(alpha);
    };
    window.addEventListener('deviceorientation', handler);
    return () => window.removeEventListener('deviceorientation', handler);
  }, [sensorActive]);

  const handleLocateGps = () => {
    if (!navigator.geolocation) {
      showToast(c.gpsUnsupported);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCity({
          name: c.gpsCityName,
          country: 'GPS',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          method: city.method,
        });
        showToast(c.gpsUpdated);
      },
      () => showToast(c.gpsDenied)
    );
  };

  // Prayer guide state
  const [selectedGuide, setSelectedGuide] = useState(PRAYER_GUIDES[0].id);

  // Doa state
  const [doaCat, setDoaCat] = useState('Semua');

  // Tasbih state
  const [tasbihIdx, setTasbihIdx] = useState(0);
  const [tasbihCount, setTasbihCount] = useState(0);
  const [tasbihTarget, setTasbihTarget] = useState(33);
  const activeDzikir = DZIKIR_ITEMS[tasbihIdx] ?? DZIKIR_ITEMS[0];

  // Hadith quiz state
  const [narratorFilter, setNarratorFilter] = useState('Semua');
  const quizQuestions = useMemo(
    () => (narratorFilter === 'Semua' ? HADITH_QUIZ_BANK : HADITH_QUIZ_BANK.filter((q) => q.narrator === narratorFilter)),
    [narratorFilter]
  );
  const [qIdx, setQIdx] = useState(0);
  const [qPicked, setQPicked] = useState<number | null>(null);
  const [qScore, setQScore] = useState(0);
  const [qDone, setQDone] = useState(false);
  const [hadithExplain, setHadithExplain] = useState<string | null>(null);
  const [hadithLoading, setHadithLoading] = useState(false);

  // Qadha state
  const [qadhaDate, setQadhaDate] = useState(new Date().toISOString().slice(0, 10));
  const [qadhaNote, setQadhaNote] = useState('');
  const ramadhan = getNextRamadhanCountdown();

  // Umroh counter state
  const [umrohTab, setUmrohTab] = useState<'manasik' | 'counter' | 'ziarah' | 'persiapan'>('manasik');
  const [thawafLap, setThawafLap] = useState(0);
  const [saiLap, setSaiLap] = useState(0);

  const askHadithExplain = async (hadithText: string, narrator: string, topic: string) => {
    setHadithLoading(true);
    setHadithExplain(null);
    try {
      const res = await fetch('/api/ai/hadith-explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hadithText, narrator, topic, language }),
      });
      const data = await res.json();
      if (res.ok) setHadithExplain(data.explanation);
    } catch {
      showToast(c.hadithAiErr);
    } finally {
      setHadithLoading(false);
    }
  };

  const doaCategoryLabel = (cat: string) => (cat === 'Semua' ? c.allLabel : cat);
  const narratorLabel = (n: string) => (n === 'Semua' ? c.allLabel : n);

  return (
    <div className="space-y-6 pb-10">
      <div>
        <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">{c.eyebrow}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
          {c.heading}
        </h1>
      </div>

      {/* Scrollable clean tab bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-[#DCE3DD] dark:border-[#24302A]">
        {TOOL_ORDER.map((id) => (
          <button
            key={id}
            onClick={() => setIbadahTool(id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              ibadahTool === id
                ? 'bg-[#0F5132] text-white'
                : 'text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            {TOOL_LABELS[language][id]}
          </button>
        ))}
      </div>

      {/* 1. Jadwal Sholat */}
      {ibadahTool === 'jadwal' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  {c.prayerTitle(city.name)}
                </h2>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  {prayerSchedule?.hijriDate ?? getHijriDisplay()} · {prayerSchedule?.gregorianDate ?? ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={city.name}
                  onChange={(e) => {
                    const found = CITIES.find((item) => item.name === e.target.value);
                    if (found) setCity(found);
                  }}
                  className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-1.5 text-sm"
                >
                  {CITIES.map((item) => (
                    <option key={item.name} value={item.name}>{item.name} ({item.country})</option>
                  ))}
                </select>
                <button
                  onClick={handleLocateGps}
                  aria-label={c.gpsAria}
                  className="p-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <MapPin className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A]" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-b border-[#DCE3DD] dark:border-[#24302A]">
              {prayerSchedule &&
                [
                  ['Imsak', prayerSchedule.Imsak],
                  ['Subuh', prayerSchedule.Subuh],
                  ['Terbit', prayerSchedule.Terbit],
                  ['Dzuhur', prayerSchedule.Dzuhur],
                  ['Ashar', prayerSchedule.Ashar],
                  ['Maghrib', prayerSchedule.Maghrib],
                  ['Isya', prayerSchedule.Isya],
                ].map(([label, time]) => (
                  <div key={label} className="py-3.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-[#17211C] dark:text-[#EEF2EE]">
                      {PRAYER_NAMES[language][label] ?? label}
                    </span>
                    <span className="font-mono text-base font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{time}</span>
                  </div>
                ))}
            </div>
          </div>

          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden min-h-[260px] bg-[#16201C] text-white">
            <img src={KAABA_HERO} alt={c.heroAlt} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/20" />
            <div className="absolute inset-0 p-6 flex flex-col justify-end space-y-4">
              <div>
                <p className="text-xs text-white/75">{c.liveMakkah}</p>
                <p className="mt-1 font-mono text-3xl font-semibold tabular-nums">{clocks.makkah}</p>
              </div>
              <div className="pt-3 border-t border-white/20">
                <p className="text-xs text-white/75">{c.liveMadinah}</p>
                <p className="mt-1 font-mono text-2xl font-medium tabular-nums">{clocks.madinah}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Arah Kiblat */}
      {ibadahTool === 'kiblat' && (
        <div className="max-w-xl mx-auto rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              {c.qiblaTitle(city.name)}
            </h2>
            <p className="text-sm text-[#5E6E66] dark:text-[#8FA097] tabular-nums mt-1">
              {c.qiblaMeta(qiblaBearing.toFixed(1), kaabaKm.toLocaleString(localeStr))}
            </p>
          </div>

          <div className="relative w-64 h-64 mx-auto">
            <svg viewBox="0 0 240 240" className="w-full h-full">
              <circle cx="120" cy="120" r="108" fill="none" stroke="currentColor" className="text-[#DCE3DD] dark:text-[#2A3731]" strokeWidth="2" />
              <circle cx="120" cy="120" r="88" fill="none" stroke="currentColor" className="text-[#ECEFEC] dark:text-[#1E2823]" strokeWidth="1" strokeDasharray="4 4" />
              <text x="120" y="28" textAnchor="middle" className="fill-current text-[#5E6E66] text-xs font-mono">{c.north}</text>
              <text x="120" y="220" textAnchor="middle" className="fill-current text-[#5E6E66] text-xs font-mono">{c.south}</text>
              <text x="215" y="124" textAnchor="middle" className="fill-current text-[#5E6E66] text-xs font-mono">{c.east}</text>
              <text x="25" y="124" textAnchor="middle" className="fill-current text-[#5E6E66] text-xs font-mono">{c.west}</text>
              <g
                style={{
                  transform: `rotate(${qiblaBearing - heading}deg)`,
                  transformOrigin: '120px 120px',
                  transition: 'transform 180ms ease-out',
                }}
              >
                <polygon points="120,30 129,120 111,120" fill="#0F5132" />
                <polygon points="120,192 126,120 114,120" fill="#A67C35" opacity="0.4" />
                <circle cx="120" cy="120" r="7" fill="#A67C35" />
              </g>
            </svg>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => setSensorActive((s) => !s)}
              className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26]"
            >
              {sensorActive ? c.sensorStop : c.sensorStart}
            </button>
            <button
              onClick={handleLocateGps}
              className="px-4 py-2.5 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium"
            >
              {c.refreshGps}
            </button>
          </div>
          <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.qiblaNote}</p>
        </div>
      )}

      {/* 3. Panduan Sholat */}
      {ibadahTool === 'sholat' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {PRAYER_GUIDES.map((g) => (
              <button
                key={g.id}
                onClick={() => setSelectedGuide(g.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                  selectedGuide === g.id
                    ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'border-[#DCE3DD] dark:border-[#24302A]'
                }`}
              >
                {g.category}
              </button>
            ))}
          </div>

          {(() => {
            const guide = PRAYER_GUIDES.find((g) => g.id === selectedGuide) ?? PRAYER_GUIDES[0];
            return (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
                <div>
                  <h2 className="text-xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">{guide.title}</h2>
                  <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] mt-1">{guide.summary}</p>
                </div>
                <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-[#DCE3DD] dark:border-[#24302A]">
                  {guide.steps.map((s, idx) => (
                    <div key={idx} className="py-5 flex flex-col sm:flex-row gap-5">
                      <div className="rounded-xl bg-[#F3F6F4] dark:bg-[#1A2420] p-3 self-start">
                        <PostureIcon posture={s.postureKey} />
                      </div>
                      <div className="flex-1 space-y-1.5">
                        <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                          {idx + 1}. {s.title}
                        </h3>
                        <p dir="rtl" className="font-arabic text-2xl text-end text-[#17211C] dark:text-[#EEF2EE]">{s.arabic}</p>
                        <p className="text-sm italic text-[#0F5132] dark:text-[#8AD1A8]">{s.latin}</p>
                        <p className="text-sm text-[#3F4D46] dark:text-[#B8C7BF]">{s.translation}</p>
                        <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{s.note}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 4. Doa-Doa Harian */}
      {ibadahTool === 'doa' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5">
            {DOA_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setDoaCat(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                  doaCat === cat
                    ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'border-[#DCE3DD] dark:border-[#24302A]'
                }`}
              >
                {doaCategoryLabel(cat)}
              </button>
            ))}
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {DOA_LIST.filter((d) => doaCat === 'Semua' || d.category === doaCat).map((d) => (
              <article key={d.id} className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{d.category}</p>
                    <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE] mt-0.5">{d.title}</h3>
                  </div>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(`${d.title}\n${d.arabic}\n${d.latin}\n${d.translation}`);
                      showToast(c.doaCopied);
                    }}
                    aria-label={c.copyDuaAria}
                    className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                <p dir="rtl" className="font-arabic text-2xl text-end leading-[2.2] text-[#17211C] dark:text-[#EEF2EE]">{d.arabic}</p>
                <p className="text-xs italic text-[#0F5132] dark:text-[#8AD1A8]">{d.latin}</p>
                <p className="text-sm text-[#4F5E56] dark:text-[#B0BFB7]">{d.translation}</p>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* 5. Dzikir & Tasbih Digital */}
      {ibadahTool === 'dzikir' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center space-y-5">
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
              {activeDzikir.period} · {c.targetPrefix} {tasbihTarget}x
            </p>
            <p dir="rtl" className="font-arabic text-4xl text-[#17211C] dark:text-[#EEF2EE]">{activeDzikir.arabic}</p>
            <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7]">{activeDzikir.latin} — {activeDzikir.meaning}</p>

            <button
              onClick={() => {
                const next = tasbihCount + 1;
                setTasbihCount(next);
                navigator.vibrate?.(15);
                if (next === tasbihTarget) {
                  saveTasbihLog(activeDzikir.title, next, tasbihTarget);
                }
              }}
              className="w-44 h-44 mx-auto rounded-full bg-[#0F5132] text-white flex flex-col items-center justify-center shadow-lg active:scale-95 transition-transform"
            >
              <span className="font-mono text-5xl font-semibold tabular-nums">{tasbihCount}</span>
              <span className="text-xs text-white/75 mt-1">{c.tapToCount}</span>
            </button>

            <div className="flex flex-wrap justify-center gap-2">
              {[33, 99, 100].map((targetVal) => (
                <button
                  key={targetVal}
                  onClick={() => { setTasbihTarget(targetVal); setTasbihCount(0); }}
                  className={`px-3 py-1.5 text-xs font-mono rounded-lg border ${tasbihTarget === targetVal ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]' : 'border-[#DCE3DD] dark:border-[#24302A]'}`}
                >
                  {targetVal}x
                </button>
              ))}
              <button
                onClick={() => setTasbihCount(0)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg border border-[#DCE3DD] dark:border-[#24302A]"
              >
                <RotateCcw className="w-3.5 h-3.5" /> {c.reset}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6">
            <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE] mb-4">{c.dzikirListTitle}</h3>
            <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
              {DZIKIR_ITEMS.map((d, idx) => (
                <button
                  key={d.id}
                  onClick={() => { setTasbihIdx(idx); setTasbihTarget(d.target); setTasbihCount(0); }}
                  className={`w-full py-3 px-2 flex items-center justify-between text-start rounded-lg ${idx === tasbihIdx ? 'bg-[#E8F1EC] dark:bg-[#173024]' : 'hover:bg-black/[0.03]'}`}
                >
                  <div>
                    <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">{d.title}</p>
                    <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{d.period}</p>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{d.target}x</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. Kuis Hadits */}
      {ibadahTool === 'hadits' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {['Semua', 'Bukhari', 'Muslim', 'Abu Dawud', 'Tirmidzi'].map((n) => (
                <button
                  key={n}
                  onClick={() => { setNarratorFilter(n); setQIdx(0); setQPicked(null); setQScore(0); setQDone(false); setHadithExplain(null); }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${narratorFilter === n ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]' : 'border-[#DCE3DD] dark:border-[#24302A]'}`}
                >
                  {narratorLabel(n)}
                </button>
              ))}
            </div>

            {!qDone && quizQuestions[qIdx] ? (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  {c.narratedBy} {quizQuestions[qIdx].narrator} · {c.topicLabel} {quizQuestions[qIdx].topic} · {c.questionLabel} {qIdx + 1}/{quizQuestions.length}
                </p>
                <p dir="rtl" className="font-arabic text-3xl text-end text-[#17211C] dark:text-[#EEF2EE]">
                  {quizQuestions[qIdx].hadithSnippet}
                </p>
                <p className="text-base font-medium text-[#17211C] dark:text-[#EEF2EE]">{quizQuestions[qIdx].question}</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {quizQuestions[qIdx].options.map((opt, idx) => {
                    const correct = idx === quizQuestions[qIdx].correctIndex;
                    return (
                      <button
                        key={opt}
                        disabled={qPicked !== null}
                        onClick={() => {
                          setQPicked(idx);
                          if (correct) setQScore((s) => s + 10);
                        }}
                        className={`rounded-xl border p-3.5 text-start text-sm font-medium transition-colors ${
                          qPicked !== null
                            ? correct
                              ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                              : qPicked === idx
                                ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700'
                                : 'opacity-50 border-[#DCE3DD] dark:border-[#24302A]'
                            : 'border-[#DCE3DD] dark:border-[#24302A] hover:border-[#0F5132]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {qPicked !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      onClick={() => askHadithExplain(quizQuestions[qIdx].hadithSnippet, quizQuestions[qIdx].narrator, quizQuestions[qIdx].topic)}
                      disabled={hadithLoading}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5132] dark:text-[#7BC49A] hover:underline"
                    >
                      {hadithLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{c.askHadithAi}</span>
                    </button>
                    <button
                      onClick={async () => {
                        setHadithExplain(null);
                        if (qIdx + 1 < quizQuestions.length) {
                          setQIdx((i) => i + 1);
                          setQPicked(null);
                        } else {
                          setQDone(true);
                          await saveQuizScore(narratorFilter, qScore, quizQuestions.length);
                        }
                      }}
                      className="px-5 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium"
                    >
                      {qIdx + 1 < quizQuestions.length ? c.nextQuestion : c.seeScore}
                    </button>
                  </div>
                )}
                {hadithExplain && (
                  <p className="rounded-xl bg-[#F3F6F4] dark:bg-[#1A2420] p-3.5 text-xs text-[#314038] dark:text-[#C4D3CB] leading-relaxed">
                    {hadithExplain}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 mx-auto text-[#0F5132] dark:text-[#7BC49A]" />
                <h3 className="text-xl font-semibold">{c.quizDoneTitle}</h3>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                  {qScore} {c.pointsUnit}
                </p>
                <button
                  onClick={() => { setQIdx(0); setQPicked(null); setQScore(0); setQDone(false); }}
                  className="px-5 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium"
                >
                  {c.playAgain}
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-3">
            <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.leaderboardTitle}</h3>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.leaderboardEmpty}</p>
            ) : (
              <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
                {leaderboard.map((row, i) => (
                  <div key={row.uid} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="truncate">
                      <span className="font-mono text-xs text-[#5E6E66] me-2">#{i + 1}</span>
                      {row.displayName}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{row.xp} XP</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. Ramadhan & Qadha Puasa */}
      {ibadahTool === 'ramadhan' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-2xl bg-[#0F5132] text-white p-6 space-y-3">
            <p className="text-xs text-white/75">{c.ramadhanCountdownTitle}</p>
            <p className="font-mono text-4xl font-semibold tabular-nums">
              {ramadhan.daysRemaining} {c.daysUnit}
            </p>
            <p className="text-sm text-white/85">{c.estimateLabel} {ramadhan.targetDate}</p>
            <p className="text-xs text-white/70 pt-2 border-t border-white/15">
              {c.todayHijriLabel(getHijriDisplay())}
            </p>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.qadhaTitle}</h2>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] mt-0.5">
                {c.qadhaSummary(
                  Object.values(qadhaLogs).filter((l) => l.status === 'scheduled').length,
                  Object.values(qadhaLogs).filter((l) => l.status === 'completed').length
                )}
              </p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (qadhaLogs[qadhaDate]) {
                  showToast(c.qadhaDuplicate);
                  return;
                }
                await saveQadhaLog(qadhaDate, 'scheduled', qadhaNote.trim() || undefined);
                setQadhaNote('');
                showToast(c.qadhaAdded);
              }}
              className="flex flex-wrap gap-3"
            >
              <input
                type="date"
                value={qadhaDate}
                onChange={(e) => setQadhaDate(e.target.value)}
                className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono"
              />
              <input
                type="text"
                maxLength={120}
                value={qadhaNote}
                onChange={(e) => setQadhaNote(e.target.value)}
                placeholder={c.qadhaNotePh}
                className="flex-1 min-w-[160px] rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium">
                {c.qadhaScheduleBtn}
              </button>
            </form>

            <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-[#DCE3DD] dark:border-[#24302A]">
              {Object.values(qadhaLogs)
                .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
                .map((log) => (
                  <div key={log.dateKey} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-mono tabular-nums font-medium">{log.dateKey}</span>
                      {log.note && <span className="text-xs text-[#5E6E66] ms-2">· {log.note}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => saveQadhaLog(log.dateKey, log.status === 'completed' ? 'scheduled' : 'completed', log.note)}
                        className={`text-xs font-medium px-2.5 py-1 rounded-md border ${
                          log.status === 'completed'
                            ? 'border-[#0F5132] text-[#0F5132] dark:text-[#7BC49A]'
                            : 'border-amber-600 text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {log.status === 'completed' ? c.qadhaDone : c.qadhaMarkDone}
                      </button>
                      <button onClick={() => deleteQadhaLog(log.dateKey)} aria-label={c.deleteAria} className="p-1 text-rose-600">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* 8. Panduan Umroh */}
      {ibadahTool === 'umroh' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5">
            {(['manasik', 'counter', 'ziarah', 'persiapan'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setUmrohTab(t)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border ${umrohTab === t ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]' : 'border-[#DCE3DD] dark:border-[#24302A]'}`}
              >
                {c.umrohTabs[t]}
              </button>
            ))}
          </div>

          {umrohTab === 'manasik' && (
            <div className="grid md:grid-cols-2 gap-4">
              {UMROH_STEPS.map((s) => (
                <div key={s.step} className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-2">
                  <p className="text-xs font-mono text-[#5E6E66]">{c.stepLabel(s.step)}</p>
                  <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{s.title}</h3>
                  <p dir="rtl" className="font-arabic text-2xl text-end text-[#0F5132] dark:text-[#7BC49A]">{s.arabic}</p>
                  <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7]">{s.detail}</p>
                </div>
              ))}
            </div>
          )}

          {umrohTab === 'counter' && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
                <h3 className="text-lg font-semibold">{c.thawafTitle}</h3>
                <p className="font-mono text-4xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{thawafLap} / 7</p>
                {thawafLap > 0 && (
                  <p className="text-xs italic text-[#4F5E56] dark:text-[#9FB0A7]">
                    {c.thawafPrayer(thawafLap)} {THAWAF_LAP_PRAYERS[Math.min(6, thawafLap - 1)]}
                  </p>
                )}
                <div className="flex gap-2">
                  <button onClick={() => setThawafLap((l) => Math.min(7, l + 1))} className="px-4 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium">{c.plusLap}</button>
                  <button onClick={() => setThawafLap(0)} className="px-4 py-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm">{c.reset}</button>
                </div>
              </div>
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
                <h3 className="text-lg font-semibold">{c.saiTitle}</h3>
                <p className="font-mono text-4xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">{saiLap} / 7</p>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  {saiLap === 0 ? c.saiStart : saiLap % 2 === 1 ? c.saiOdd : c.saiEven}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => setSaiLap((l) => Math.min(7, l + 1))} className="px-4 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium">{c.plusTrack}</button>
                  <button onClick={() => setSaiLap(0)} className="px-4 py-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm">{c.reset}</button>
                </div>
              </div>
            </div>
          )}

          {umrohTab === 'ziarah' && (
            <div className="grid md:grid-cols-2 gap-4">
              {UMROH_ZIARAH.map((z) => (
                <div key={z.place} className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5">
                  <p className="text-xs text-[#0F5132] dark:text-[#7BC49A]">{z.city}</p>
                  <h3 className="text-base font-semibold mt-1">{z.place}</h3>
                  <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] mt-1">{z.note}</p>
                </div>
              ))}
            </div>
          )}

          {umrohTab === 'persiapan' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-3">
                <h3 className="text-base font-semibold">{c.checklistTitle}</h3>
                {UMROH_CHECKLIST.map((item) => (
                  <label key={item.id} className="flex items-center gap-3 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={umrohChecked.includes(item.id)}
                      onChange={() => toggleUmrohCheck(item.id)}
                      className="accent-[#0F5132] w-4 h-4"
                    />
                    <span className={umrohChecked.includes(item.id) ? 'line-through text-[#7B8B83]' : ''}>{item.label}</span>
                  </label>
                ))}
              </div>
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-2">
                  <h3 className="text-base font-semibold">{c.prohibitionsTitle}</h3>
                  <ul className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] space-y-1 list-disc list-inside">
                    {UMROH_PROHIBITIONS.map((p) => <li key={p}>{p}</li>)}
                  </ul>
                </div>
                <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-2">
                  <h3 className="text-base font-semibold">{c.dictTitle}</h3>
                  <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823]">
                    {UMROH_ARABIC_PHRASES.map((p) => (
                      <div key={p.latin} className="py-2 flex items-center justify-between text-xs gap-3">
                        <span dir="rtl" className="font-arabic text-xl">{p.ar}</span>
                        <span className="text-[#5E6E66]">{p.latin}</span>
                        <span className="font-medium text-end">{p.id}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
                  <strong className="text-[#17211C] dark:text-[#EEF2EE]">{c.emergencyPrefix}</strong> {c.emergencyBody}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 9. Panduan Jenazah */}
      {ibadahTool === 'jenazah' && (
        <div className="grid md:grid-cols-2 gap-5">
          {JENAZAH_STAGES.map((st) => (
            <div key={st.stage} className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-3">
              <p className="text-xs font-mono text-[#0F5132] dark:text-[#7BC49A]">{c.stageLabel(st.stage)}</p>
              <h3 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">{st.title}</h3>
              <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7]">{st.summary}</p>
              <ul className="space-y-1.5 text-sm text-[#3F4D46] dark:text-[#B8C7BF] list-disc list-inside">
                {st.points.map((pt) => <li key={pt}>{pt}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
