import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Feather,
  Fingerprint,
  GraduationCap,
  Headphones,
  Heart,
  HeartHandshake,
  Layers,
  Mail,
  MapPin,
  MessageSquareText,
  Pause,
  Plane,
  Play,
  ScrollText,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp, type AccountRole, type AppView, type IbadahTool } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { DAILY_TADABBUR_VERSES } from '../data/quranOffline';
import { WaqfArabicText } from './WaqfGlyph';
import { ReadingStatsCard } from './ReadingStatsCard';
import { getHijriDisplay, getNextPrayer, getNextRamadhanCountdown } from '../lib/prayerTimes';
import { TALIM_LESSONS } from '../data/talimLessons';
import { DOA_LIST } from '../data/worshipData';
import { STRINGS, type AppLanguage } from '../lib/i18n';
import { formatAyahMarker } from '../lib/tajwid';

const HERO_SLIDE_IMAGES: { src: string; alt: string }[] = [
  { src: '/src/assets/images/hero_iqraplus_arch_1798388940264.jpg', alt: 'Jadwal Sholat — arsitektur masjid iqra+' },
  { src: '/src/assets/images/hero_hadith_quran_1798404332461.jpg', alt: 'Hadits keutamaan belajar dan mengajar Al-Qur\'an' },
  { src: '/src/assets/images/hero_spotlight_learning_1798404333205.jpg', alt: 'Spotlight ekosistem belajar modern iqra+' },
  { src: '/src/assets/images/hero_donation_charity_1798404334933.jpg', alt: 'Dukung pengembangan & infaq jariyah iqra+' },
  { src: '/src/assets/images/hero_updates_modern_1798404334986.jpg', alt: 'Perkembangan terkini aplikasi iqra+' },
];
const SUPPORT_EMAIL = 'iqraplusapp@gmail.com';
const SUPPORT_TIERS = [
  { id: 't1', idr: 'Rp 25.000', usd: '$2', ar: '٢٥ ألف روبية' },
  { id: 't2', idr: 'Rp 50.000', usd: '$5', ar: '٥٠ ألف روبية' },
  { id: 't3', idr: 'Rp 100.000', usd: '$10', ar: '١٠٠ ألف روبية' },
  { id: 't4', idr: 'Rp 250.000', usd: '$25', ar: '٢٥٠ ألف روبية' },
];

const HERO_SLIDE_MS = 6500;
const HERO_SLIDE_COUNT = 5;

const HERO_COPY: Record<
  AppLanguage,
  {
    tabs: [string, string, string, string, string];
    pauseAria: string;
    playAria: string;
    prevAria: string;
    nextAria: string;
    slideCounter: (idx: number, total: number) => string;
    hadithEyebrow: string;
    hadithLatin: string;
    hadithTranslation: string;
    hadithSource: string;
    hadithCta: string;
    hadithSecondaryCta: string;
    spotlightEyebrow: string;
    spotlightTitle: string;
    spotlightSub: string;
    spotlightItems: { title: string; desc: string }[];
    spotlightCta: string;
    donateEyebrow: string;
    donateTitle: string;
    donateSub: string;
    donatePoints: string[];
    donateCta: string;
    updatesEyebrow: string;
    updatesTitle: string;
    updatesSub: string;
    updates: { label: string; detail: string }[];
    updatesCta: string;
    roleStripPrefix: string;
    roleStripCta: string;
    roleStripSub: Record<AccountRole, string>;
  }
> = {
  id: {
    tabs: ['Jadwal Sholat', 'Hadits Al-Qur\'an', 'Spotlight Fitur', 'Dukung Donasi', 'Update Terkini'],
    pauseAria: 'Jeda slider utama',
    playAria: 'Putar otomatis slider utama',
    prevAria: 'Slide sebelumnya',
    nextAria: 'Slide berikutnya',
    slideCounter: (i, n) => `${i} / ${n}`,
    hadithEyebrow: 'Keutamaan Belajar & Mengajar Al-Qur\'an',
    hadithLatin: 'Khairukum man ta‘allamal-Qur’āna wa ‘allamah.',
    hadithTranslation: '“Sebaik-baik kalian adalah orang yang belajar Al-Qur’an dan mengajarkannya.”',
    hadithSource: 'HR. Al-Bukhari no. 5027',
    hadithCta: 'Mulai Ta\'lim & Pre-Test',
    hadithSecondaryCta: 'Lihat Kuis Hadits',
    spotlightEyebrow: 'Spotlight Ekosistem iqra+',
    spotlightTitle: 'Ekosistem Al-Qur\'an Lengkap: Dari Hijaiyah hingga Tahfidz AI',
    spotlightSub: 'Tujuh metode belajar Nusantara, koreksi bacaan live per kata, setoran hafalan 604 halaman, dan kelas multi-tenant.',
    spotlightItems: [
      { title: 'Ta\'lim Multi-Metode', desc: '7 metode populer Indonesia (Iqro\', Qiro\'ati, Ummi, Tilawati, Yanbu\'a, Al-Baghdadi, Wafa) + Pre-Test adaptif.' },
      { title: 'Tadarus Auto-Follow AI', desc: 'Tanda warna kata realtime (hijau, kuning, merah), waveform suara, dan evaluasi makhraj & tajwid.' },
      { title: 'Tahfidz 604 Halaman', desc: 'Setoran Per Ayat, Per Surat & Per Halaman, Mode Hafalan auto-reveal, Intip Kata, serta murojaah SM-2.' },
      { title: 'Kelas & Multi-Tenant', desc: 'Peran Institusi, Guru, Santri & Orang Tua dengan kode undangan kelas 6 karakter.' },
    ],
    spotlightCta: 'Kelola Kelas & Lembaga',
    donateEyebrow: 'Infaq Jariyah Digital',
    donateTitle: 'Dukung Pengembangan & Operasional iqra+',
    donateSub: 'Setiap kontribusi membantu menjaga server tetap cepat, memperkaya materi Ta\'lim & Tadabbur, serta menjaga aplikasi bebas iklan untuk umat.',
    donatePoints: ['100% bebas iklan & gratis diakses', 'Pemeliharaan server & audio murottal', 'Pengembangan kurikulum pesantren & kelas'],
    donateCta: 'Dukung Sekarang',
    updatesEyebrow: 'Perkembangan Terkini iqra+',
    updatesTitle: 'AI Tahsin Live, Mode Hafalan & Penomoran Ayat Arab',
    updatesSub: 'Rangkuman pembaruan aktif yang siap digunakan sekarang di seluruh modul belajar dan ibadah.',
    updates: [
      { label: 'Ta\'lim + Suara AI', detail: 'Latihan dengar lambat/normal, kirim rekaman suara & evaluasi realtime.' },
      { label: 'Tadarus Auto-Follow', detail: 'Kontrol mikrofon melayang di atas mushaf dengan penandaan warna otomatis.' },
      { label: 'Tahfidz & Hafalan', detail: 'Mode Per Ayat/Surat/Halaman 604, uji penuh/50%, dan buka kata otomatis.' },
      { label: 'Angka Arab & Pengaturan', detail: 'Penomoran ayat Arab (﴿١﴾), GPS & pencarian kota, pratinjau font, 3 bahasa RTL & PWA.' },
    ],
    updatesCta: 'Coba Tadarus AI',
    roleStripPrefix: 'Mode Aktif',
    roleStripCta: 'Buka Kelas & Lembaga',
    roleStripSub: {
      institusi: 'Kelola profil pesantren/madrasah dan pantau aktivitas belajar',
      guru: 'Buka kelas baru, bagikan token undangan, dan pantau santri',
      santri: 'Gabung kelas pakai token dan lanjutkan level Ta\'lim Anda',
      orangtua: 'Pantau progres mengaji & hafalan ananda melalui kode kelas',
    },
  },
  en: {
    tabs: ['Prayer Times', 'Quran Hadith', 'Feature Spotlight', 'Support Us', 'Latest Updates'],
    pauseAria: 'Pause hero slider',
    playAria: 'Auto-play hero slider',
    prevAria: 'Previous slide',
    nextAria: 'Next slide',
    slideCounter: (i, n) => `${i} / ${n}`,
    hadithEyebrow: 'Virtue of Learning & Teaching the Qur\'an',
    hadithLatin: 'Khairukum man ta‘allamal-Qur’āna wa ‘allamah.',
    hadithTranslation: '“The best among you are those who learn the Qur’an and teach it.”',
    hadithSource: 'Sahih al-Bukhari 5027',
    hadithCta: 'Start Ta\'lim & Pre-Test',
    hadithSecondaryCta: 'Explore Hadith Quiz',
    spotlightEyebrow: 'iqra+ Platform Spotlight',
    spotlightTitle: 'Complete Qur\'an Ecosystem: From Hijaiyah to AI Tahfidz',
    spotlightSub: 'Seven Indonesian learning methods, live word-by-word reading feedback, 604-page memorization, and multi-tenant classes.',
    spotlightItems: [
      { title: 'Multi-Method Ta\'lim', desc: '7 popular methods (Iqro\', Qiro\'ati, Ummi, Tilawati, Yanbu\'a, Al-Baghdadi, Wafa) + adaptive pre-test.' },
      { title: 'Auto-Follow AI Tadarus', desc: 'Live word color marking (green, amber, red), waveform, and makhraj & tajwid review.' },
      { title: '604-Page Tahfidz', desc: 'By Ayah, Surah, or Mushaf page with auto-reveal Memorization Mode, peek word & SM-2 review.' },
      { title: 'Multi-Tenant Classes', desc: 'Institution, Teacher, Student & Parent roles with 6-character class join tokens.' },
    ],
    spotlightCta: 'Open Classes & Org',
    donateEyebrow: 'Ongoing Charity (Sadaqah Jariyah)',
    donateTitle: 'Support the Growth of iqra+',
    donateSub: 'Your support keeps servers fast, expands Ta\'lim & Tadabbur content, and ensures iqra+ stays ad-free for everyone.',
    donatePoints: ['Ad-free & free for students', 'Server & recitation audio upkeep', 'New curriculum & school features'],
    donateCta: 'Support iqra+',
    updatesEyebrow: 'Latest iqra+ Progress',
    updatesTitle: 'Live AI Tahsin, Memorization Mode & Arabic Ayah Numbers',
    updatesSub: 'A summary of active updates available now across every study and worship module.',
    updates: [
      { label: 'Ta\'lim + Voice AI', detail: 'Normal/slow audio drills, voice submission & realtime feedback.' },
      { label: 'Auto-Follow Tadarus', detail: 'Sticky top mic bar above the mushaf with live word color tracking.' },
      { label: 'Tahfidz & Recall', detail: 'Ayah/Surah/Page 604 scope, full/50% hidden mode & auto-reveal words.' },
      { label: 'Arabic Numerals & Settings', detail: 'Eastern Arabic ayah markers (﴿١﴾), GPS & city search, font preview, ID/EN/AR RTL & PWA.' },
    ],
    updatesCta: 'Try AI Tadarus',
    roleStripPrefix: 'Active Mode',
    roleStripCta: 'Open Classes & Org',
    roleStripSub: {
      institusi: 'Manage school/pesantren profile and oversee learning activity',
      guru: 'Open classes, share invite tokens, and track student progress',
      santri: 'Join a class with a token and continue your Ta\'lim level',
      orangtua: 'Follow your child\'s reading and memorization progress',
    },
  },
  ar: {
    tabs: ['مواقيت الصلاة', 'حديث القرآن', 'أبرز المزايا', 'ادعم التطبيق', 'آخر التطورات'],
    pauseAria: 'إيقاف العرض التلقائي',
    playAria: 'تشغيل العرض التلقائي',
    prevAria: 'الشريحة السابقة',
    nextAria: 'الشريحة التالية',
    slideCounter: (i, n) => `${i} / ${n}`,
    hadithEyebrow: 'فضل تعلّم القرآن وتعليمه',
    hadithLatin: 'Khairukum man ta‘allamal-Qur’āna wa ‘allamah.',
    hadithTranslation: '«خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ» — رواه البخاري.',
    hadithSource: 'صحيح البخاري ٥٠٢٧',
    hadithCta: 'ابدأ التعليم واختبار المستوى',
    hadithSecondaryCta: 'اختبار الحديث',
    spotlightEyebrow: 'أبرز مزايا منصة iqra+',
    spotlightTitle: 'منصة قرآنية متكاملة: من الحروف الهجائية حتى التحفيظ الذكي',
    spotlightSub: 'سبعة مناهج تعليمية معتمدة، وتتبع فوري للتلاوة كلمة بكلمة، وحفظ المصحف (٦٠٤ صفحات) وفصول متعددة الأدوار.',
    spotlightItems: [
      { title: 'تعليم متعدد المناهج', desc: '٧ مناهج (إقرأ، قراءتي، أمي، تلاوتي، ينبوع، البغدادي، وفا) مع اختبار مستوى تكيّفي.' },
      { title: 'تدارس بالتتبع التلقائي', desc: 'تلوين فوري للكلمات (أخضر، أصفر، أحمر)، موجات صوتية، وتقييم المخارج والتجويد.' },
      { title: 'تحفيظ ٦٠٤ صفحات', desc: 'حسب الآية أو السورة أو الصفحة مع وضع الحفظ التلقائي وتلميح الكلمات ومراجعة SM-2.' },
      { title: 'فصول متعددة الأدوار', desc: 'أدوار المؤسسة والمعلم والطالب وولي الأمر برمز انضمام من ٦ أحرف.' },
    ],
    spotlightCta: 'إدارة الفصول والمؤسسة',
    donateEyebrow: 'صدقة جارية رقمية',
    donateTitle: 'ادعم تطوير تطبيق iqra+ واستمراره',
    donateSub: 'يساهم دعمكم في استمرارية الخوادم وإثراء محتوى التعليم والتدبر وإبقاء التطبيق خالياً من الإعلانات للجميع.',
    donatePoints: ['تطبيق مجاني وخالٍ من الإعلانات', 'صيانة الخوادم وصوتيات التلاوة', 'تطوير مناهج المعاهد والفصول'],
    donateCta: 'ساهم الآن',
    updatesEyebrow: 'آخر تطورات تطبيق iqra+',
    updatesTitle: 'التحسين الذكي المباشر، وضع الحفظ وأرقام الآيات العربية',
    updatesSub: 'ملخص التحديثات المتاحة الآن في جميع وحدات التعلّم والعبادة.',
    updates: [
      { label: 'التعليم + الصوت الذكي', detail: 'استماع عادي/بطيء، إرسال تسجيل صوتي وتقييم فوري.' },
      { label: 'تدارس بالتتبع الفوري', detail: 'شريط ميكروفون ثابت أعلى المصحف مع تلوين تلقائي للكلمات.' },
      { label: 'التحفيظ والمراجعة', detail: 'نطاق آية/سورة/صفحة ٦٠٤ ووضع إخفاء كلي أو ٥٠٪.' },
      { label: 'أرقام عربية وإعدادات', detail: 'أرقام آيات عربية (﴿١﴾)، GPS وبحث المدن، معاينة الخط، ٣ لغات RTL وPWA.' },
    ],
    updatesCta: 'جرّب التدارس الذكي',
    roleStripPrefix: 'الوضع الحالي',
    roleStripCta: 'افتح الفصول والمؤسسة',
    roleStripSub: {
      institusi: 'إدارة ملف المعهد أو المدرسة ومتابعة النشاط التعليمي',
      guru: 'فتح فصول جديدة ومشاركة رموز الدعوة ومتابعة الطلاب',
      santri: 'الانضمام إلى الفصل عبر الرمز ومواصلة مستواك التعليمي',
      orangtua: 'متابعة تقدم الأبناء في التلاوة والحفظ عبر رمز الفصل',
    },
  },
};

export const HomeView: React.FC = () => {
  const {
    user,
    language,
    setView,
    setIbadahTool,
    setActiveSurah,
    lastReadSurah,
    lastReadAyah,
    xp,
    streakDays,
    city,
    prayerSchedule,
    talimProgress,
    tadarusLogs,
    tahfidzItems,
    journals,
    showToast,
    activeRole,
    myClasses,
    joinedClasses,
    dailyPageTarget,
    todayPagesRead,
    reminderEnabled,
    reminderTime,
    weeklySummary,
    khatamPlan,
    saveKhatamPlan,
  } = useApp();

  const t = STRINGS[language];
  const d = t.dashboard;
  const hc = HERO_COPY[language];

  const [makkahTime, setMakkahTime] = useState('--:--');
  const [heroSlide, setHeroSlide] = useState(0); // 0..4
  const [heroAutoPlay, setHeroAutoPlay] = useState(true);
  const [heroHovering, setHeroHovering] = useState(false);
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0); // 0 = Ayat Hari Ini, 1 = Doa Pilihan
  const [autoPlay, setAutoPlay] = useState(true);
  const [isHoveringSlider, setIsHoveringSlider] = useState(false);
  const [donationOpen, setDonationOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState('t2');
  const swipeStartX = useRef<number | null>(null);
  const isRtl = language === 'ar';

  const goHeroSlide = useCallback((nextIdx: number) => {
    setHeroSlide(((nextIdx % HERO_SLIDE_COUNT) + HERO_SLIDE_COUNT) % HERO_SLIDE_COUNT);
  }, []);

  const stepHeroSlide = useCallback((delta: number) => {
    setHeroSlide((prev) => (((prev + delta) % HERO_SLIDE_COUNT) + HERO_SLIDE_COUNT) % HERO_SLIDE_COUNT);
  }, []);

  const handleHeroPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    swipeStartX.current = e.clientX;
  };

  const handleHeroPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (swipeStartX.current === null) return;
    const dx = e.clientX - swipeStartX.current;
    swipeStartX.current = null;
    if (Math.abs(dx) < 42) return;
    const forward = isRtl ? dx > 0 : dx < 0;
    stepHeroSlide(forward ? 1 : -1);
  };

  const handleHeroKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepHeroSlide(isRtl ? -1 : 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepHeroSlide(isRtl ? 1 : -1);
    }
  };

  const getHeroPanelClass = (idx: number) => {
    if (heroSlide === idx) {
      return 'opacity-100 translate-x-0 scale-100 blur-0 pointer-events-auto z-10';
    }
    const isBefore = idx < heroSlide;
    const offsetClass = isBefore
      ? isRtl
        ? 'translate-x-8'
        : '-translate-x-8'
      : isRtl
        ? '-translate-x-8'
        : 'translate-x-8';
    return `opacity-0 ${offsetClass} scale-[0.985] blur-[2px] pointer-events-none z-0`;
  };

  useEffect(() => {
    const updateClock = () => {
      try {
        setMakkahTime(
          new Intl.DateTimeFormat('id-ID', {
            timeZone: 'Asia/Riyadh',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          }).format(new Date())
        );
      } catch {
        setMakkahTime('--:--');
      }
    };
    updateClock();
    const timer = window.setInterval(updateClock, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-slide between Ayat Hari Ini and Doa Pilihan every 7 seconds
  useEffect(() => {
    if (!autoPlay || isHoveringSlider) return;
    const interval = window.setInterval(() => {
      setActiveSlide((prev) => (prev === 0 ? 1 : 0));
    }, 7000);
    return () => window.clearInterval(interval);
  }, [autoPlay, isHoveringSlider, activeSlide]);

  // Enterprise Hero auto-slider (5 slides)
  useEffect(() => {
    if (!heroAutoPlay || heroHovering) return;
    const timer = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % HERO_SLIDE_COUNT);
    }, HERO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [heroAutoPlay, heroHovering, heroSlide]);

  const roleMeta = {
    institusi: { icon: Building2, tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
    guru: { icon: Users, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
    santri: { icon: GraduationCap, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300' },
    orangtua: { icon: UserCheck, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
  }[activeRole];
  const ActiveRoleIcon = roleMeta.icon;
  const classCount = activeRole === 'guru' ? myClasses.length : joinedClasses.length;

  const pillarTiles: {
    id: AppView;
    title: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
    tint: string;
  }[] = [
    { id: 'talim', title: t.pillars.talim.title, sub: t.pillars.talim.sub, icon: GraduationCap, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300' },
    { id: 'tadarus', title: t.pillars.tadarus.title, sub: t.pillars.tadarus.sub, icon: Headphones, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
    { id: 'tahfidz', title: t.pillars.tahfidz.title, sub: t.pillars.tahfidz.sub, icon: Layers, tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
    { id: 'tafhim', title: t.pillars.tafhim.title, sub: t.pillars.tafhim.sub, icon: BookOpen, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
    { id: 'tadabbur', title: t.pillars.tadabbur.title, sub: t.pillars.tadabbur.sub, icon: Feather, tint: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' },
    { id: 'ustadz', title: t.pillars.ustadz.title, sub: t.pillars.ustadz.sub, icon: MessageSquareText, tint: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  ];

  const ibadahTiles: {
    tool: IbadahTool;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    tint: string;
  }[] = [
    { tool: 'jadwal', title: t.ibadahLabels.jadwal, icon: Clock, tint: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' },
    { tool: 'kiblat', title: t.ibadahLabels.kiblat, icon: Compass, tint: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300' },
    { tool: 'sholat', title: t.ibadahLabels.sholat, icon: HeartHandshake, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
    { tool: 'doa', title: t.ibadahLabels.doa, icon: ScrollText, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
    { tool: 'dzikir', title: t.ibadahLabels.dzikir, icon: Fingerprint, tint: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300' },
    { tool: 'hadits', title: t.ibadahLabels.hadits, icon: Trophy, tint: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300' },
    { tool: 'ramadhan', title: t.ibadahLabels.ramadhan, icon: Calendar, tint: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { tool: 'umroh', title: t.ibadahLabels.umroh, icon: Plane, tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
    { tool: 'jenazah', title: t.ibadahLabels.jenazah, icon: Sparkles, tint: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  ];

  const lastSurahMeta = useMemo(() => SURAHS.find((s) => s.number === lastReadSurah) ?? SURAHS[0], [lastReadSurah]);
  const nextPrayer = prayerSchedule ? getNextPrayer(prayerSchedule) : null;
  const dailyVerse = DAILY_TADABBUR_VERSES[new Date().getDate() % DAILY_TADABBUR_VERSES.length];
  const dailyDoa = DOA_LIST[new Date().getDate() % DOA_LIST.length];
  const ramadhan = getNextRamadhanCountdown();
  const completedLessons = Object.values(talimProgress).filter((l) => l.completed).length;
  const pagesLogged = tadarusLogs.reduce((acc, l) => acc + l.pagesRead, 0);
  const firstName = user?.displayName?.split(' ')[0];

  const localizedNextPrayer = nextPrayer
    ? d.prayerNames[nextPrayer.name] ?? nextPrayer.name
    : '';

  const copyDoa = () => {
    navigator.clipboard?.writeText(
      `${dailyDoa.title}\n${dailyDoa.arabic}\n${dailyDoa.latin}\n${dailyDoa.translation}`
    );
    showToast(d.copiedDoa);
  };

  return (
    <div className="space-y-6 pb-4">
      {/* Enterprise Automatic 5-Slide Hero Carousel */}
      <section
        tabIndex={0}
        onMouseEnter={() => setHeroHovering(true)}
        onMouseLeave={() => setHeroHovering(false)}
        onPointerDown={handleHeroPointerDown}
        onPointerUp={handleHeroPointerUp}
        onPointerCancel={() => {
          swipeStartX.current = null;
        }}
        onKeyDown={handleHeroKeyDown}
        aria-roledescription="carousel"
        aria-label="iqra+ Highlights"
        className="group rounded-3xl overflow-hidden bg-[#0D2118] text-white relative shadow-[0_12px_32px_-16px_rgba(15,81,50,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5132]/60 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0D1210] touch-pan-y select-none"
      >
        {/* Layered Background Photography with Smooth Cross-Fade & Subtle Ken Burns Drift */}
        <div className="absolute inset-0 overflow-hidden bg-[#0D2118]">
          {HERO_SLIDE_IMAGES.map((img, idx) => {
            const active = heroSlide === idx;
            return (
              <div
                key={img.src}
                className={`absolute inset-0 transition-opacity duration-[900ms] carousel-ease ${
                  active ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                <img
                  src={img.src}
                  alt={img.alt}
                  referrerPolicy="no-referrer"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  className={`w-full h-full object-cover object-center opacity-70 will-change-transform ${
                    active ? 'animate-hero-ken-burns' : 'scale-105'
                  }`}
                  style={
                    active
                      ? { animationPlayState: heroAutoPlay && !heroHovering ? 'running' : 'paused' }
                      : undefined
                  }
                />
              </div>
            );
          })}
        </div>

        {/* Measured Directional Contrast Scrim (cross-fades smoothly per slide tone) */}
        {[
          'from-[#071D13]/94 via-[#0C3523]/78 to-[#071C13]/42',
          'from-[#0B1C16]/94 via-[#122D23]/78 to-[#131C14]/42',
          'from-[#071A1F]/94 via-[#0D322E]/78 to-[#091D1A]/42',
          'from-[#1E160A]/94 via-[#18271D]/78 to-[#0B1E15]/42',
          'from-[#08191B]/94 via-[#112A30]/78 to-[#0A1C1A]/42',
        ].map((grad, idx) => (
          <div
            key={grad}
            aria-hidden="true"
            className={`absolute inset-0 bg-gradient-to-r rtl:bg-gradient-to-l ${grad} transition-opacity duration-[900ms] carousel-ease pointer-events-none ${
              heroSlide === idx ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ))}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/15 pointer-events-none"
        />

        {/* Subtle Inner Frame Hairline */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-3xl ring-1 ring-inset ring-white/12 pointer-events-none z-20"
        />

        {/* Content Surface */}
        <div className="relative z-10 p-6 sm:p-8 lg:p-9 flex flex-col justify-between gap-6">
          {/* Stacked Slide Viewport (zero height jitter, true directional cross-transition) */}
          <div className="grid items-center">
            {/* Slide 1: Jadwal Sholat */}
            <div
              aria-hidden={heroSlide !== 0}
              className={`col-start-1 row-start-1 flex flex-col justify-center gap-6 transition-[opacity,transform,filter] duration-[650ms] carousel-ease will-change-transform ${getHeroPanelClass(0)}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
                <div className="space-y-2 max-w-xl">
                  <p className="text-xs font-medium tracking-wide text-white/80 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-[#A9DFBE]" />
                    <span>{city.name}</span>
                    <span aria-hidden="true" className="text-white/40">·</span>
                    <span>{prayerSchedule?.hijriDate ?? getHijriDisplay()}</span>
                  </p>
                  <h1 className="text-2xl sm:text-3xl lg:text-[2.1rem] font-semibold tracking-tight leading-[1.2] text-balance">
                    {firstName ? d.greetingNamed(firstName) : d.greeting}
                  </h1>
                  <p className="text-sm sm:text-[15px] text-white/80 max-w-md leading-relaxed">
                    {nextPrayer
                      ? d.nextPrayer(localizedNextPrayer, nextPrayer.time, nextPrayer.remainingText)
                      : d.fallbackSubtitle}
                  </p>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                  <div className="text-start sm:text-end">
                    <p className="text-[11px] text-white/70 tracking-wide">{d.makkahClock}</p>
                    <p className="font-mono text-2xl sm:text-[28px] font-semibold tabular-nums leading-none mt-1 tracking-tight">
                      {makkahTime}
                    </p>
                  </div>
                  <button
                    tabIndex={heroSlide === 0 ? 0 : -1}
                    onClick={() => {
                      setActiveSurah(lastReadSurah);
                      setView('tafhim');
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-white text-[#0F5132] px-4 py-2.5 text-xs font-semibold hover:bg-[#E8F1EC] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 shadow-sm"
                  >
                    <span>{d.continueRead(lastSurahMeta.name, lastReadAyah)}</span>
                    <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>

              {prayerSchedule && (
                <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5 pt-4 border-t border-white/15">
                  {[
                    ['Subuh', prayerSchedule.Subuh],
                    ['Dzuhur', prayerSchedule.Dzuhur],
                    ['Ashar', prayerSchedule.Ashar],
                    ['Maghrib', prayerSchedule.Maghrib],
                    ['Isya', prayerSchedule.Isya],
                  ].map(([name, time]) => {
                    const isNext = nextPrayer?.name === name;
                    return (
                      <button
                        key={name}
                        tabIndex={heroSlide === 0 ? 0 : -1}
                        onClick={() => {
                          setIbadahTool('jadwal');
                          setView('ibadah');
                        }}
                        className={`rounded-xl py-2.5 px-1.5 text-center transition-all duration-200 ${
                          isNext
                            ? 'bg-white/18 ring-1 ring-white/45 shadow-xs'
                            : 'hover:bg-white/10'
                        }`}
                      >
                        <p
                          className={`text-[10px] sm:text-xs truncate ${
                            isNext ? 'text-white font-semibold' : 'text-white/75'
                          }`}
                        >
                          {d.prayerNames[name] ?? name}
                        </p>
                        <p className="font-mono text-xs sm:text-sm font-semibold tabular-nums mt-0.5">
                          {time}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Slide 2: Hadits Keutamaan Belajar & Mengajar Al-Qur'an */}
            <div
              aria-hidden={heroSlide !== 1}
              className={`col-start-1 row-start-1 flex flex-col lg:flex-row lg:items-center justify-between gap-6 transition-[opacity,transform,filter] duration-[650ms] carousel-ease will-change-transform ${getHeroPanelClass(1)}`}
            >
              <div className="space-y-3 max-w-2xl">
                <p className="text-xs font-medium tracking-wide text-[#A9DFBE]">
                  {hc.hadithEyebrow} <span aria-hidden="true" className="text-white/40 mx-1">·</span> {hc.hadithSource}
                </p>
                <p dir="rtl" className="font-arabic text-3xl sm:text-4xl lg:text-[2.6rem] text-start leading-[1.95] text-white">
                  خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ
                </p>
                <p className="text-xs sm:text-[13px] italic text-white/75">{hc.hadithLatin}</p>
                <p className="text-sm sm:text-base text-white/92 leading-relaxed max-w-xl">
                  {hc.hadithTranslation}
                </p>
              </div>
              <div className="flex flex-wrap sm:flex-row lg:flex-col gap-2.5 shrink-0">
                <button
                  tabIndex={heroSlide === 1 ? 0 : -1}
                  onClick={() => setView('talim')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-[#0F5132] px-5 py-2.5 text-xs font-semibold hover:bg-[#E8F1EC] active:scale-[0.98] transition-all whitespace-nowrap shadow-sm"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>{hc.hadithCta}</span>
                </button>
                <button
                  tabIndex={heroSlide === 1 ? 0 : -1}
                  onClick={() => {
                    setIbadahTool('hadits');
                    setView('ibadah');
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/12 ring-1 ring-inset ring-white/25 text-white px-5 py-2.5 text-xs font-medium hover:bg-white/20 active:scale-[0.98] transition-all whitespace-nowrap"
                >
                  <Trophy className="w-4 h-4" />
                  <span>{hc.hadithSecondaryCta}</span>
                </button>
              </div>
            </div>

            {/* Slide 3: Spotlight Fitur iqra+ (hairline editorial columns, zero nested boxes) */}
            <div
              aria-hidden={heroSlide !== 2}
              className={`col-start-1 row-start-1 flex flex-col justify-center gap-5 transition-[opacity,transform,filter] duration-[650ms] carousel-ease will-change-transform ${getHeroPanelClass(2)}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <p className="text-xs font-medium tracking-wide text-[#8CE2C9]">{hc.spotlightEyebrow}</p>
                  <h2 className="text-xl sm:text-2xl lg:text-[1.75rem] font-semibold tracking-tight leading-snug text-balance">
                    {hc.spotlightTitle}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/80 leading-relaxed max-w-xl">
                    {hc.spotlightSub}
                  </p>
                </div>
                <button
                  tabIndex={heroSlide === 2 ? 0 : -1}
                  onClick={() => setView('kelas')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white text-[#0F5132] px-5 py-2.5 text-xs font-semibold hover:bg-[#E8F1EC] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 self-start sm:self-auto shadow-sm"
                >
                  <span>{hc.spotlightCta}</span>
                  <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3.5 pt-4 border-t border-white/15 lg:divide-x rtl:lg:divide-x-reverse divide-white/12">
                {hc.spotlightItems.map((item, i) => (
                  <div key={item.title} className={`space-y-1 ${i > 0 ? 'lg:ps-5' : ''}`}>
                    <p className="text-xs font-semibold text-white">{item.title}</p>
                    <p className="text-[11.5px] text-white/75 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Slide 4: Dukung Donasi Pengembangan iqra+ */}
            <div
              aria-hidden={heroSlide !== 3}
              className={`col-start-1 row-start-1 flex flex-col lg:flex-row lg:items-center justify-between gap-6 transition-[opacity,transform,filter] duration-[650ms] carousel-ease will-change-transform ${getHeroPanelClass(3)}`}
            >
              <div className="space-y-3 max-w-2xl">
                <p className="text-xs font-medium tracking-wide text-[#F0D594]">{hc.donateEyebrow}</p>
                <h2 className="text-xl sm:text-2xl lg:text-[1.9rem] font-semibold tracking-tight leading-snug text-balance">
                  {hc.donateTitle}
                </h2>
                <p className="text-sm sm:text-[15px] text-white/84 leading-relaxed max-w-xl">
                  {hc.donateSub}
                </p>
                <ul className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-white/90">
                  {hc.donatePoints.map((pt) => (
                    <li key={pt} className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#F0D594] shrink-0" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                tabIndex={heroSlide === 3 ? 0 : -1}
                onClick={() => setDonationOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F0D594] text-[#241B07] px-6 py-3 text-xs sm:text-sm font-semibold hover:bg-[#F5E1B1] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 self-start lg:self-center shadow-sm"
              >
                <Heart className="w-4 h-4" />
                <span>{hc.donateCta}</span>
              </button>
            </div>

            {/* Slide 5: Perkembangan Terkini Aplikasi iqra+ (hairline editorial columns) */}
            <div
              aria-hidden={heroSlide !== 4}
              className={`col-start-1 row-start-1 flex flex-col justify-center gap-5 transition-[opacity,transform,filter] duration-[650ms] carousel-ease will-change-transform ${getHeroPanelClass(4)}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <p className="text-xs font-medium tracking-wide text-[#9FD5DF]">{hc.updatesEyebrow}</p>
                  <h2 className="text-xl sm:text-2xl lg:text-[1.75rem] font-semibold tracking-tight leading-snug text-balance">
                    {hc.updatesTitle}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/80 leading-relaxed max-w-xl">
                    {hc.updatesSub}
                  </p>
                </div>
                <button
                  tabIndex={heroSlide === 4 ? 0 : -1}
                  onClick={() => setView('tadarus')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white text-[#0F5132] px-5 py-2.5 text-xs font-semibold hover:bg-[#E8F1EC] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 self-start sm:self-auto shadow-sm"
                >
                  <span>{hc.updatesCta}</span>
                  <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3.5 pt-4 border-t border-white/15 lg:divide-x rtl:lg:divide-x-reverse divide-white/12">
                {hc.updates.map((u, i) => (
                  <div key={u.label} className={`space-y-1 ${i > 0 ? 'lg:ps-5' : ''}`}>
                    <p className="text-xs font-semibold text-[#9FD5DF]">{u.label}</p>
                    <p className="text-[11.5px] text-white/80 leading-relaxed">{u.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Unified Bottom Control Bar: Animated Progress Indicators + Subtle Navigation */}
          <div className="flex items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-0.5" role="tablist" aria-label="Slide navigation">
              {Array.from({ length: HERO_SLIDE_COUNT }).map((_, idx) => {
                const active = heroSlide === idx;
                return (
                  <button
                    key={idx}
                    role="tab"
                    aria-selected={active}
                    onClick={() => goHeroSlide(idx)}
                    aria-label={hc.tabs[idx]}
                    className="h-8 px-1 inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-full"
                  >
                    <span
                      className={`relative block h-1.5 rounded-full overflow-hidden transition-[width,background-color] duration-500 carousel-ease ${
                        active ? 'w-12 bg-white/25' : 'w-2.5 bg-white/30 hover:bg-white/55'
                      }`}
                    >
                      {active && (
                        <span
                          key={`${heroSlide}-${heroAutoPlay}`}
                          className="absolute inset-0 bg-white rounded-full origin-left rtl:origin-right animate-hero-progress"
                          style={{
                            animationDuration: `${HERO_SLIDE_MS}ms`,
                            animationPlayState: heroAutoPlay && !heroHovering ? 'running' : 'paused',
                          }}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => stepHeroSlide(-1)}
                aria-label={hc.prevAria}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-white/10 hover:bg-white/22 text-white active:scale-95 transition-all"
              >
                <ChevronLeft className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
              </button>
              <button
                onClick={() => setHeroAutoPlay((p) => !p)}
                aria-label={heroAutoPlay ? hc.pauseAria : hc.playAria}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-white/10 hover:bg-white/22 text-white active:scale-95 transition-all"
              >
                {heroAutoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => stepHeroSlide(1)}
                aria-label={hc.nextAria}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-white/10 hover:bg-white/22 text-white active:scale-95 transition-all"
              >
                <ChevronRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Active Multi-Tenant Role Quick Bar */}
      <section className="rounded-2xl border border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${roleMeta.tint}`}>
            <ActiveRoleIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
              {hc.roleStripPrefix}: {t.roleLabels[activeRole]}
              {classCount > 0 ? ` · ${classCount}` : ''}
            </p>
            <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] truncate">
              {hc.roleStripSub[activeRole]}
            </p>
          </div>
        </div>
        <button
          onClick={() => setView('kelas')}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] px-3.5 py-2 text-xs font-semibold hover:bg-[#D7E8DE] dark:hover:bg-[#1E402F] transition-colors whitespace-nowrap shrink-0"
        >
          <span>{hc.roleStripCta}</span>
          <ArrowRight className={`w-3.5 h-3.5 ${language === 'ar' ? 'rotate-180' : ''}`} />
        </button>
      </section>

      {/* Mobile-Friendly Core 5 Pillars Icon Launcher */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
            {d.mainPrograms}
          </h2>
          <span className="text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
            {d.talimCompleted(completedLessons, TALIM_LESSONS.length)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {pillarTiles.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className="rounded-2xl border border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] p-4 text-start hover:border-[#0F5132] dark:hover:border-[#4E9F72] transition-colors flex sm:flex-col items-center sm:items-start gap-3 active:scale-[0.98]"
              >
                <span className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${item.tint}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] truncate">
                    {item.sub}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Mobile-Friendly Worship Quick Icon Grid */}
      <section className="rounded-3xl border border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
            {d.dailyWorship}
          </h2>
          <button
            onClick={() => setView('ibadah')}
            className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A] hover:underline"
          >
            {d.allMenu} {language === 'ar' ? '←' : '→'}
          </button>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
          {ibadahTiles.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.tool}
                onClick={() => {
                  setIbadahTool(item.tool);
                  setView('ibadah');
                }}
                className="flex flex-col items-center gap-2 py-2.5 px-1 rounded-2xl hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors active:scale-95"
              >
                <span className={`w-11 h-11 rounded-2xl flex items-center justify-center ${item.tint}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-[#314038] dark:text-[#C4D3CB] leading-none">
                  {item.title}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Dashboard Split: Unified Ayat + Doa Auto-Slider Card & KPI/Ramadhan */}
      <section className="grid lg:grid-cols-12 gap-5 items-stretch">
        {/* Unified Switchable Auto-Slider Card: Ayat Hari Ini & Doa Pilihan */}
        <article
          onMouseEnter={() => setIsHoveringSlider(true)}
          onMouseLeave={() => setIsHoveringSlider(false)}
          className="lg:col-span-7 rounded-3xl border border-[#E3E9E4] dark:border-[#212C27] bg-[#FFFEFA] dark:bg-[#131A17] p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          {/* Slider Header: Switch Tabs + Auto-Slide Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EDF2EE] dark:bg-[#1B2420]">
              <button
                onClick={() => setActiveSlide(0)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeSlide === 0
                    ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                    : 'text-[#5E6E66] dark:text-[#8FA097] hover:text-[#17211C] dark:hover:text-[#EEF2EE]'
                }`}
              >
                {d.dailyVerseTab}
              </button>
              <button
                onClick={() => setActiveSlide(1)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeSlide === 1
                    ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                    : 'text-[#5E6E66] dark:text-[#8FA097] hover:text-[#17211C] dark:hover:text-[#EEF2EE]'
                }`}
              >
                {d.dailyDoaTab}
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setActiveSlide((prev) => (prev === 0 ? 1 : 0))}
                aria-label={d.prevSlideAria}
                className="p-1.5 rounded-lg text-[#5E6E66] dark:text-[#8FA097] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <ChevronLeft className={`w-4 h-4 ${language === 'ar' ? 'rotate-180' : ''}`} />
              </button>
              <button
                onClick={() => setAutoPlay((p) => !p)}
                aria-label={autoPlay ? d.pauseAutoAria : d.playAutoAria}
                className="p-1.5 rounded-lg text-[#5E6E66] dark:text-[#8FA097] hover:bg-black/5 dark:hover:bg-white/5"
              >
                {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => setActiveSlide((prev) => (prev === 0 ? 1 : 0))}
                aria-label={d.nextSlideAria}
                className="p-1.5 rounded-lg text-[#5E6E66] dark:text-[#8FA097] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <ChevronRight className={`w-4 h-4 ${language === 'ar' ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>

          {/* Stacked Slide Body with Smooth Directional Transition */}
          <div className="grid items-center">
            <div
              aria-hidden={activeSlide !== 0}
              className={`col-start-1 row-start-1 space-y-4 transition-[opacity,transform] duration-500 carousel-ease ${
                activeSlide === 0
                  ? 'opacity-100 translate-x-0 pointer-events-auto z-10'
                  : `opacity-0 ${isRtl ? 'translate-x-5' : '-translate-x-5'} pointer-events-none z-0`
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[#5E6E66] dark:text-[#8FA097]">
                <span className="font-medium text-[#0F5132] dark:text-[#7BC49A]">{d.dailyVerseTab}</span>
                <span>QS. {dailyVerse.surahName} : {dailyVerse.ayahNumber}</span>
              </div>
              <p dir="rtl" className="font-arabic text-2xl sm:text-3xl text-right leading-[2.2] text-[#17211C] dark:text-[#EEF2EE]">
                <WaqfArabicText arabic={dailyVerse.arabic} language={language} />{' '}
                <span className="text-[#A67C35] dark:text-[#DFC27D] text-2xl select-none">
                  {formatAyahMarker(dailyVerse.ayahNumber)}
                </span>
              </p>
              <p className="text-sm text-[#3F4D46] dark:text-[#B8C7BF] leading-relaxed">
                &ldquo;{dailyVerse.translation}&rdquo;
              </p>
            </div>

            <div
              aria-hidden={activeSlide !== 1}
              className={`col-start-1 row-start-1 space-y-3.5 transition-[opacity,transform] duration-500 carousel-ease ${
                activeSlide === 1
                  ? 'opacity-100 translate-x-0 pointer-events-auto z-10'
                  : `opacity-0 ${isRtl ? '-translate-x-5' : 'translate-x-5'} pointer-events-none z-0`
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#5E6E66] dark:text-[#8FA097]">
                <span className="font-medium text-[#0F5132] dark:text-[#7BC49A]">
                  {dailyDoa.category} · {dailyDoa.title}
                </span>
                <button
                  tabIndex={activeSlide === 1 ? 0 : -1}
                  onClick={copyDoa}
                  aria-label={d.copyDoaAria}
                  className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              <p dir="rtl" className="font-arabic text-2xl sm:text-3xl text-right leading-[2.2] text-[#17211C] dark:text-[#EEF2EE]">
                {dailyDoa.arabic}
              </p>
              <p className="text-xs italic text-[#0F5132] dark:text-[#8AD1A8]">
                {dailyDoa.latin}
              </p>
              <p className="text-sm text-[#3F4D46] dark:text-[#B8C7BF] leading-relaxed">
                &ldquo;{dailyDoa.translation}&rdquo;
              </p>
            </div>
          </div>

          {/* Slide Footer: Progress Indicators + Action Link */}
          <div className="pt-4 border-t border-[#ECEFEC] dark:border-[#1E2823] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-0.5">
              {[0, 1].map((idx) => {
                const active = activeSlide === idx;
                return (
                  <button
                    key={idx}
                    onClick={() => setActiveSlide(idx as 0 | 1)}
                    aria-label={idx === 0 ? d.dailyVerseTab : d.dailyDoaTab}
                    className="h-8 px-1 inline-flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5132]/40"
                  >
                    <span
                      className={`relative block h-1.5 rounded-full overflow-hidden transition-[width,background-color] duration-500 carousel-ease ${
                        active
                          ? 'w-10 bg-[#0F5132]/20 dark:bg-[#7BC49A]/25'
                          : 'w-2 bg-[#CBD4CE] dark:bg-[#2F3D36] hover:bg-[#9FB0A5]'
                      }`}
                    >
                      {active && (
                        <span
                          key={`${activeSlide}-${autoPlay}`}
                          className="absolute inset-0 bg-[#0F5132] dark:bg-[#7BC49A] rounded-full origin-left rtl:origin-right animate-hero-progress"
                          style={{
                            animationDuration: '7000ms',
                            animationPlayState: autoPlay && !isHoveringSlider ? 'running' : 'paused',
                          }}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeSlide === 0 ? (
              <button
                onClick={() => setView('tadabbur')}
                className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:underline whitespace-nowrap shrink-0"
              >
                {d.writeReflection} {language === 'ar' ? '←' : '→'}
              </button>
            ) : (
              <button
                onClick={() => {
                  setIbadahTool('doa');
                  setView('ibadah');
                }}
                className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:underline whitespace-nowrap shrink-0"
              >
                {d.viewAllDoa} {language === 'ar' ? '←' : '→'}
              </button>
            )}
          </div>
        </article>

        {/* Right Column: Compact KPIs + Ramadhan Countdown */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="rounded-3xl border border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] p-5 grid grid-cols-2 gap-4 flex-1 content-center">
            <div>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{d.streak}</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                {streakDays} <span className="text-xs font-sans font-normal text-[#5E6E66]">{d.daysUnit}</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{d.totalXp}</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
                {xp}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{d.tadarusLabel}</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
                {pagesLogged.toFixed(1)} <span className="text-xs font-sans font-normal text-[#5E6E66]">{d.pagesUnit}</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{d.memorizeJournal}</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
                {tahfidzItems.length} / {journals.length}
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300 flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] truncate">{d.ramadhanLabel}</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
                  {d.ramadhanDays(ramadhan.daysRemaining)}
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                setIbadahTool('ramadhan');
                setView('ibadah');
              }}
              className="px-3.5 py-2 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold hover:bg-[#D7E8DE] dark:hover:bg-[#1E402F] transition-colors shrink-0"
            >
              {d.qadhaLink}
            </button>
          </div>
        </div>
      </section>

      {/* Weekly Summary, Daily Target & Local Reminder */}
      {(() => {
        const maxWeeklyPages = Math.max(dailyPageTarget, ...weeklySummary.map((b) => b.pages), 1);
        const dailyPct = Math.min(100, Math.round((todayPagesRead / Math.max(0.5, dailyPageTarget)) * 100));
        const totalWeekPages = weeklySummary.reduce((acc, b) => acc + b.pages, 0);
        const totalWeekSubs = weeklySummary.reduce((acc, b) => acc + b.submissions, 0);
        const todayIso = new Date().toISOString().slice(0, 10);
        return (
          <section className="rounded-3xl border border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                  {language === 'en' ? 'Weekly Summary & Daily Target' : language === 'ar' ? 'الملخص الأسبوعي والهدف اليومي' : 'Ringkasan Mingguan & Target Harian'}
                </p>
                <h2 className="text-base sm:text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE] mt-0.5 tabular-nums">
                  {todayPagesRead.toFixed(1)} / {dailyPageTarget} {d.pagesUnit} · {dailyPct}%
                </h2>
              </div>
              <div className="flex items-center gap-3 text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                <span>
                  7h: <strong className="font-mono text-[#17211C] dark:text-[#EEF2EE]">{totalWeekPages.toFixed(1)}</strong> {d.pagesUnit}
                </span>
                <span>
                  {language === 'en' ? 'Submissions' : language === 'ar' ? 'التسميعات' : 'Setoran'}:{' '}
                  <strong className="font-mono text-[#17211C] dark:text-[#EEF2EE]">{totalWeekSubs}</strong>
                </span>
              </div>
            </div>

            <div className="h-2 rounded-full bg-[#EDF2EE] dark:bg-[#1B2420] overflow-hidden">
              <div
                className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all duration-300"
                style={{ width: `${dailyPct}%` }}
              />
            </div>

            {/* 7-day bar chart */}
            <div className="grid grid-cols-7 gap-2 pt-1 items-end">
              {weeklySummary.map((bucket) => {
                const isToday = bucket.dateKey === todayIso;
                const heightPct = bucket.pages > 0 ? Math.max(12, Math.round((bucket.pages / maxWeeklyPages) * 100)) : 6;
                return (
                  <div key={bucket.dateKey} className="flex flex-col items-center gap-1.5">
                    <div className="w-full h-16 flex items-end justify-center">
                      <div
                        title={`${bucket.dateKey}: ${bucket.pages} hlm · ${bucket.submissions} setoran`}
                        className={`w-full max-w-[34px] rounded-t-lg transition-all duration-300 ${
                          isToday
                            ? 'bg-[#0F5132] dark:bg-[#7BC49A]'
                            : bucket.pages > 0
                              ? 'bg-[#7BB392] dark:bg-[#2F6A4A]'
                              : 'bg-[#E6ECE7] dark:bg-[#1E2823]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-medium truncate ${
                        isToday ? 'text-[#0F5132] dark:text-[#7BC49A] font-bold' : 'text-[#5E6E66] dark:text-[#8FA097]'
                      }`}
                    >
                      {bucket.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {reminderEnabled && todayPagesRead < dailyPageTarget && (
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 text-[#314038] dark:text-[#C4D3CB]">
                  <Clock className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
                  <span>
                    {language === 'en'
                      ? `Daily reminder set for ${reminderTime} — ${(dailyPageTarget - todayPagesRead).toFixed(1)} pages left today.`
                      : language === 'ar'
                        ? `التذكير اليومي مضبوط على ${reminderTime} — تبقى ${(dailyPageTarget - todayPagesRead).toFixed(1)} صفحة اليوم.`
                        : `Pengingat lokal aktif pukul ${reminderTime} — sisa ${(dailyPageTarget - todayPagesRead).toFixed(1)} halaman untuk target hari ini.`}
                  </span>
                </span>
                <button
                  onClick={() => setView('tadarus')}
                  className="font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:underline whitespace-nowrap"
                >
                  {language === 'en' ? 'Read now' : language === 'ar' ? 'اقرأ الآن' : 'Lanjut Tadarus'} {language === 'ar' ? '←' : '→'}
                </button>
              </div>
            )}
          </section>
        );
      })()}

      {/* Khatam Tracker Card */}
      {(() => {
        const totalPages = khatamPlan?.totalPages || 604;
        const completedPages = khatamPlan?.completedPages || 0;
        const targetDays = khatamPlan?.targetDays || 30;
        const pct = Math.min(100, Math.round((completedPages / totalPages) * 100));
        const dailyPace = Math.max(1, Math.ceil(totalPages / targetDays));
        const remainingPages = Math.max(0, totalPages - completedPages);
        const estDaysLeft = remainingPages > 0 ? Math.ceil(remainingPages / dailyPace) : 0;
        const isCompleted = khatamPlan?.status === 'completed' || completedPages >= totalPages;
        const presets = [15, 30, 60, 90];

        const kc =
          language === 'en'
            ? {
                title: 'Khatam Tracker',
                subtitle: khatamPlan
                  ? isCompleted
                    ? 'Alhamdulillah, target completed!'
                    : `Target ${targetDays} days · ${dailyPace} pages/day · ~${estDaysLeft} days left`
                  : 'Set a target to pace your full 604-page Mushaf journey.',
                progressLabel: `${completedPages.toFixed(1)} / ${totalPages} pages`,
                presetLabel: 'Target days:',
                daySuffix: 'd',
                completedBadge: 'Completed',
                cta: 'Open Tadarus',
                toast: (d: number) => `Khatam plan updated to ${d} days.`,
              }
            : language === 'ar'
              ? {
                  title: 'متابع الختمة',
                  subtitle: khatamPlan
                    ? isCompleted
                      ? 'الحمد لله، اكتملت الختمة!'
                      : `الهدف ${targetDays} يوماً · ${dailyPace} صفحة يومياً · متبقي نحو ${estDaysLeft} يوماً`
                    : 'حدد هدفاً زمنياً لتنظيم ختمة المصحف (٦٠٤ صفحة).',
                  progressLabel: `${completedPages.toFixed(1)} / ${totalPages} صفحة`,
                  presetLabel: 'مدة الختمة:',
                  daySuffix: 'ي',
                  completedBadge: 'مكتملة',
                  cta: 'افتح التدارس',
                  toast: (d: number) => `تم تحديث خطة الختمة إلى ${d} يوماً.`,
                }
              : {
                  title: 'Target Khatam',
                  subtitle: khatamPlan
                    ? isCompleted
                      ? 'Alhamdulillah, target khatam tercapai!'
                      : `Target ${targetDays} hari · ${dailyPace} hlm/hari · estimasi ${estDaysLeft} hari lagi`
                    : 'Atur target hari untuk membagi bacaan 604 halaman Mushaf.',
                  progressLabel: `${completedPages.toFixed(1)} / ${totalPages} halaman`,
                  presetLabel: 'Pilih target:',
                  daySuffix: ' hr',
                  completedBadge: 'Khatam',
                  cta: 'Buka Tadarus',
                  toast: (d: number) => `Target khatam diatur menjadi ${d} hari.`,
                };

        return (
          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
                  <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    {kc.title}
                  </h2>
                  {isCompleted && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      {kc.completedBadge}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{kc.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setView('tadarus')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:underline whitespace-nowrap shrink-0"
              >
                <span>{kc.cta}</span>
                <span>{isRtl ? '←' : '→'}</span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#4F5E56] dark:text-[#9FB0A7]">{kc.progressLabel}</span>
                <span className="font-semibold text-[#0F5132] dark:text-[#7BC49A]">{pct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-[#E8EDE9] dark:bg-[#1E2823] overflow-hidden">
                <div
                  className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{kc.presetLabel}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {presets.map((days) => {
                  const active = khatamPlan?.targetDays === days;
                  return (
                    <button
                      key={days}
                      type="button"
                      onClick={() => {
                        void saveKhatamPlan(days).then(() => {
                          showToast(kc.toast(days));
                        });
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums border transition-colors ${
                        active
                          ? 'border-[#0F5132] bg-[#0F5132] text-white dark:border-[#7BC49A] dark:bg-[#1D4E35] dark:text-[#EEF2EE]'
                          : 'border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0E1411] text-[#314038] dark:text-[#C4D3CB] hover:border-[#0F5132]/50'
                      }`}
                    >
                      {days}
                      {kc.daySuffix}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })()}

      {/* 30-Day Reading Heatmap & Milestone Badges */}
      <ReadingStatsCard compact />

      {/* Tasteful Donation / Infaq Support Card */}
      <section className="rounded-3xl border border-[#E3E9E4] dark:border-[#212C27] bg-gradient-to-br from-[#FBF8F1] to-[#F3F8F4] dark:from-[#151D19] dark:to-[#111915] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-start gap-4 max-w-2xl">
          <span className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300 flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5" />
          </span>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#8A6D2F] dark:text-[#DFC27D]">
              {d.donationTag}
            </p>
            <h2 className="text-base sm:text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              {d.donationTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#4F5E56] dark:text-[#9FB0A7] leading-relaxed">
              {d.donationBody}
            </p>
          </div>
        </div>
        <button
          onClick={() => setDonationOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F5132] text-white px-5 py-2.5 text-sm font-medium hover:bg-[#0B3E26] transition-colors whitespace-nowrap shrink-0"
        >
          <Heart className="w-4 h-4" />
          <span>{d.donationButton}</span>
        </button>
      </section>

      {/* Support Modal (Transparent — no hardcoded bank accounts) */}
      {donationOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setDonationOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="donation-modal-title"
            className="relative z-10 w-full max-w-md rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img src="/icon.svg" alt="iqra+" className="w-10 h-10 rounded-xl shrink-0" />
                <div>
                  <h3 id="donation-modal-title" className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    {d.donationModalTitle}
                  </h3>
                  <p className="text-xs text-[#8A6D2F] dark:text-[#DFC27D] font-medium">{d.donationTag}</p>
                </div>
              </div>
              <button
                onClick={() => setDonationOpen(false)}
                aria-label={d.donationClose}
                className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] leading-relaxed">
              {d.donationModalSubtitle}
            </p>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#5E6E66] dark:text-[#8FA097]">
                {d.donationTiersLabel}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {SUPPORT_TIERS.map((tier) => (
                  <button
                    key={tier.id}
                    onClick={() => setSelectedTier(tier.id)}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold tabular-nums transition-colors ${
                      selectedTier === tier.id
                        ? 'border-[#0F5132] bg-[#E8F1EC] text-[#0F5132] dark:border-[#7BC49A] dark:bg-[#173024] dark:text-[#8AD1A8]'
                        : 'border-[#DCE3DD] dark:border-[#24302A] text-[#314038] dark:text-[#C4D3CB] hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    {language === 'en' ? tier.usd : language === 'ar' ? tier.ar : tier.idr}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] leading-relaxed rounded-xl bg-[#F4F6F3] dark:bg-[#19221E] p-3.5">
              {d.donationCustomNote}
            </p>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#DCE3DD] dark:border-[#24302A] p-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Mail className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{d.donationContactLabel}</p>
                  <p className="text-xs font-mono font-medium text-[#17211C] dark:text-[#EEF2EE] truncate">
                    {SUPPORT_EMAIL}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(SUPPORT_EMAIL);
                  showToast(d.donationCopiedEmail);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-medium hover:bg-[#0B3E26] transition-colors shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{d.donationCopyEmail}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
