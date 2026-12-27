import React, { useEffect, useMemo, useState } from 'react';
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
    spotlightTitle: 'Satu Platform Al-Qur\'an untuk Pribadi hingga Pesantren',
    spotlightSub: 'Belajar terstruktur dari huruf Hijaiyah hingga tadabbur, tahfidz, kelas multi-tenant, dan forum AI Ustadz.',
    spotlightItems: [
      { title: 'Pre-Test Penempatan', desc: 'Tes adaptif cepat langsung menuju jilid yang sesuai.' },
      { title: 'Kelas & Token Santri', desc: 'Guru buka kelas, santri gabung pakai kode 6 karakter.' },
      { title: 'Tahsin & AI Ustadz', desc: 'Koreksi bacaan dan tanya jawab Islami 24 jam.' },
      { title: 'Ibadah & Offline PWA', desc: 'Jadwal sholat, kiblat, doa, dzikir tanpa iklan.' },
    ],
    spotlightCta: 'Kelola Kelas & Lembaga',
    donateEyebrow: 'Infaq Jariyah Digital',
    donateTitle: 'Dukung Pengembangan & Operasional iqra+',
    donateSub: 'Setiap kontribusi membantu menjaga server tetap cepat, memperkaya materi Ta\'lim & Tadabbur, serta menjaga aplikasi bebas iklan untuk umat.',
    donatePoints: ['100% bebas iklan & gratis diakses', 'Pemeliharaan server & audio murottal', 'Pengembangan kurikulum pesantren & kelas'],
    donateCta: 'Dukung Sekarang',
    updatesEyebrow: 'Perkembangan Terkini iqra+',
    updatesTitle: 'Rilis Multi-Tenant, Pre-Test Penempatan & Hero Baru',
    updatesSub: 'Pembaruan terbaru untuk mempercepat pembelajaran Al-Qur\'an di lembaga, kelas, dan keluarga.',
    updates: [
      { label: 'Multi-Role', detail: 'Switch akun Institusi, Guru/Ustadz, Santri & Orang Tua' },
      { label: 'Kelas Token', detail: 'Buka kelas, salin/reset token undangan & pantau progres' },
      { label: 'Pre-Test Ta\'lim', detail: 'Uji kemampuan 6 soal untuk langsung lompat ke Jilid tepat' },
      { label: '3 Bahasa & RTL', detail: 'Dukungan penuh Indonesia, English, dan العربية' },
    ],
    updatesCta: 'Coba Fitur Kelas',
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
    spotlightTitle: 'One Qur\'an Ecosystem for Learners & Institutions',
    spotlightSub: 'Structured learning from Hijaiyah foundations to tahfidz, tadabbur, multi-tenant classes, and AI Ustadz Q&A.',
    spotlightItems: [
      { title: 'Placement Pre-Test', desc: 'Quick adaptive test to jump straight to your level.' },
      { title: 'Classes & Invite Tokens', desc: 'Teachers open rooms with 6-character join tokens.' },
      { title: 'Tahsin & AI Ustadz', desc: 'Recitation guidance and Islamic Q&A forum.' },
      { title: 'Daily Worship & PWA', desc: 'Prayer times, qibla, duas & offline support.' },
    ],
    spotlightCta: 'Open Classes & Org',
    donateEyebrow: 'Ongoing Charity (Sadaqah Jariyah)',
    donateTitle: 'Support the Growth of iqra+',
    donateSub: 'Your support keeps servers fast, expands Ta\'lim & Tadabbur content, and ensures iqra+ stays ad-free for everyone.',
    donatePoints: ['Ad-free & free for students', 'Server & recitation audio upkeep', 'New curriculum & school features'],
    donateCta: 'Support iqra+',
    updatesEyebrow: 'Latest iqra+ Progress',
    updatesTitle: 'Multi-Tenant Roles, Placement Test & Enterprise Hero',
    updatesSub: 'Recent enhancements designed to accelerate Qur\'an learning across schools, teachers, and families.',
    updates: [
      { label: 'Multi-Role', detail: 'Switch between Institution, Teacher, Student & Parent' },
      { label: 'Class Tokens', detail: 'Create classes, share/reset 6-char tokens & track rosters' },
      { label: 'Ta\'lim Pre-Test', detail: '6-question placement test to skip mastered volumes' },
      { label: '3 Languages & RTL', detail: 'Full Indonesian, English, and Arabic support' },
    ],
    updatesCta: 'Explore Classes',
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
    spotlightTitle: 'منصة قرآنية متكاملة للأفراد والمؤسسات التعليمية',
    spotlightSub: 'تعلّم متدرج من الحروف الهجائية حتى التحفيظ والتدبر والفصول متعددة الأدوار ومنتدى الأستاذ الذكي.',
    spotlightItems: [
      { title: 'اختبار تحديد المستوى', desc: 'تقييم سريع للانتقال مباشرة إلى المستوى المناسب.' },
      { title: 'الفصول ورموز الدعوة', desc: 'ينشئ المعلم فصلاً برمز انضمام من ٦ أحرف.' },
      { title: 'التحسين والأستاذ الذكي', desc: 'مراجعة التلاوة وإجابة الاستفسارات الإسلامية.' },
      { title: 'العبادات والعمل دون إنترنت', desc: 'مواقيت الصلاة والقبلة والأدعية كـ PWA.' },
    ],
    spotlightCta: 'إدارة الفصول والمؤسسة',
    donateEyebrow: 'صدقة جارية رقمية',
    donateTitle: 'ادعم تطوير تطبيق iqra+ واستمراره',
    donateSub: 'يساهم دعمكم في استمرارية الخوادم وإثراء محتوى التعليم والتدبر وإبقاء التطبيق خالياً من الإعلانات للجميع.',
    donatePoints: ['تطبيق مجاني وخالٍ من الإعلانات', 'صيانة الخوادم وصوتيات التلاوة', 'تطوير مناهج المعاهد والفصول'],
    donateCta: 'ساهم الآن',
    updatesEyebrow: 'آخر تطورات تطبيق iqra+',
    updatesTitle: 'أدوار متعددة، اختبار تحديد المستوى، وواجهة رئيسية مطوّرة',
    updatesSub: 'أحدث التحسينات لتسريع رحلة تعلّم القرآن في المدارس والحلقات والأسرة.',
    updates: [
      { label: 'أدوار متعددة', detail: 'التبديل بين المؤسسة والمعلم والطالب وولي الأمر' },
      { label: 'رموز الفصول', detail: 'إنشاء الفصول ومشاركة رمز الدعوة ومتابعة الطلاب' },
      { label: 'اختبار المستوى', detail: '٦ أسئلة لتحديد الجزء المناسب دون البدء من الصفر' },
      { label: '٣ لغات ودعم RTL', detail: 'دعم كامل للإندونيسية والإنجليزية والعربية' },
    ],
    updatesCta: 'جرّب ميزة الفصول',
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
  }, [autoPlay, isHoveringSlider]);

  // Enterprise Hero auto-slider (5 slides)
  useEffect(() => {
    if (!heroAutoPlay || heroHovering) return;
    const timer = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % HERO_SLIDE_COUNT);
    }, HERO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [heroAutoPlay, heroHovering]);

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
        onMouseEnter={() => setHeroHovering(true)}
        onMouseLeave={() => setHeroHovering(false)}
        aria-roledescription="carousel"
        aria-label="iqra+ Highlights"
        className="rounded-3xl overflow-hidden border border-[#E3E9E4] dark:border-[#212C27] bg-[#10261D] text-white relative shadow-sm"
      >
        {HERO_SLIDE_IMAGES.map((img, idx) => (
          <img
            key={img.src}
            src={img.src}
            alt={img.alt}
            referrerPolicy="no-referrer"
            loading={idx === 0 ? 'eager' : 'lazy'}
            className={`absolute inset-0 w-full h-full object-cover object-center transition-all duration-700 ease-out ${
              heroSlide === idx ? 'opacity-60 scale-100' : 'opacity-0 scale-105 pointer-events-none'
            }`}
          />
        ))}
        <div
          className={`absolute inset-0 transition-colors duration-700 ${
            heroSlide === 0
              ? 'bg-gradient-to-br from-[#082116]/90 via-[#0F3F29]/72 to-[#092217]/55'
              : heroSlide === 1
                ? 'bg-gradient-to-br from-[#0D1E19]/92 via-[#143328]/72 to-[#1D241C]/52'
                : heroSlide === 2
                  ? 'bg-gradient-to-br from-[#091F24]/90 via-[#0F3833]/72 to-[#0E241E]/55'
                  : heroSlide === 3
                    ? 'bg-gradient-to-br from-[#231B0E]/92 via-[#1D2D21]/72 to-[#0D2118]/52'
                    : 'bg-gradient-to-br from-[#0B1E1A]/92 via-[#142D34]/74 to-[#0D1F1B]/52'
          }`}
        />

        <div className="relative p-5 sm:p-7 flex flex-col justify-between min-h-[268px] sm:min-h-[280px] gap-5">
          {/* Slide Top Control Bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full pb-0.5" role="tablist">
              {hc.tabs.map((label, idx) => {
                const active = heroSlide === idx;
                return (
                  <button
                    key={label}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setHeroSlide(idx)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors shrink-0 ${
                      active
                        ? 'bg-white text-[#0F5132] font-semibold'
                        : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    {idx + 1}. {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 shrink-0 ms-auto">
              <span className="text-[11px] font-mono tabular-nums text-white/70 px-1.5 hidden sm:inline">
                {hc.slideCounter(heroSlide + 1, HERO_SLIDE_COUNT)}
              </span>
              <button
                onClick={() => setHeroSlide((prev) => (prev - 1 + HERO_SLIDE_COUNT) % HERO_SLIDE_COUNT)}
                aria-label={hc.prevAria}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <ChevronLeft className={`w-4 h-4 ${language === 'ar' ? 'rotate-180' : ''}`} />
              </button>
              <button
                onClick={() => setHeroAutoPlay((p) => !p)}
                aria-label={heroAutoPlay ? hc.pauseAria : hc.playAria}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                {heroAutoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => setHeroSlide((prev) => (prev + 1) % HERO_SLIDE_COUNT)}
                aria-label={hc.nextAria}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <ChevronRight className={`w-4 h-4 ${language === 'ar' ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>

          {/* Slide 1: Jadwal Sholat */}
          {heroSlide === 0 && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs text-white/80 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{city.name} · {prayerSchedule?.hijriDate ?? getHijriDisplay()}</span>
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-snug">
                    {firstName ? d.greetingNamed(firstName) : d.greeting}
                  </h1>
                  <p className="text-sm text-white/80 max-w-md">
                    {nextPrayer
                      ? d.nextPrayer(localizedNextPrayer, nextPrayer.time, nextPrayer.remainingText)
                      : d.fallbackSubtitle}
                  </p>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <div className="text-start sm:text-end">
                    <p className="text-[11px] text-white/75">{d.makkahClock}</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums leading-none mt-1">
                      {makkahTime}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setActiveSurah(lastReadSurah);
                      setView('tafhim');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#0F5132] px-4 py-2 text-xs font-semibold hover:bg-[#E8F1EC] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{d.continueRead(lastSurahMeta.name, lastReadAyah)}</span>
                    <ArrowRight className={`w-3.5 h-3.5 ${language === 'ar' ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>

              {prayerSchedule && (
                <div className="grid grid-cols-5 gap-2 pt-3.5 border-t border-white/15">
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
                        onClick={() => {
                          setIbadahTool('jadwal');
                          setView('ibadah');
                        }}
                        className={`rounded-xl py-2 px-1.5 text-center transition-colors ${
                          isNext ? 'bg-white/20 ring-1 ring-white/40' : 'hover:bg-white/10'
                        }`}
                      >
                        <p className="text-[10px] sm:text-xs text-white/80 truncate">
                          {d.prayerNames[name] ?? name}
                        </p>
                        <p className="font-mono text-xs sm:text-sm font-semibold tabular-nums mt-0.5">{time}</p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Slide 2: Hadits Keutamaan Belajar & Mengajar Al-Qur'an */}
          {heroSlide === 1 && (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2.5 max-w-2xl">
                <p className="text-xs font-medium text-[#A9DFBE]">
                  {hc.hadithEyebrow} · {hc.hadithSource}
                </p>
                <p dir="rtl" className="font-arabic text-3xl sm:text-4xl text-start leading-[2] text-white">
                  خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ
                </p>
                <p className="text-xs italic text-white/75">{hc.hadithLatin}</p>
                <p className="text-sm sm:text-base text-white/95 leading-relaxed">
                  {hc.hadithTranslation}
                </p>
              </div>
              <div className="flex sm:flex-row lg:flex-col gap-2.5 shrink-0">
                <button
                  onClick={() => setView('talim')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white text-[#0F5132] px-4 py-2.5 text-xs font-semibold hover:bg-[#E8F1EC] transition-colors whitespace-nowrap"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>{hc.hadithCta}</span>
                </button>
                <button
                  onClick={() => {
                    setIbadahTool('hadits');
                    setView('ibadah');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 text-white px-4 py-2.5 text-xs font-medium hover:bg-white/25 transition-colors whitespace-nowrap"
                >
                  <Trophy className="w-4 h-4" />
                  <span>{hc.hadithSecondaryCta}</span>
                </button>
              </div>
            </div>
          )}

          {/* Slide 3: Spotlight Fitur iqra+ */}
          {heroSlide === 2 && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <p className="text-xs font-medium text-[#8CE2C9]">{hc.spotlightEyebrow}</p>
                  <h2 className="text-xl sm:text-2xl font-semibold tracking-tight leading-snug">
                    {hc.spotlightTitle}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/80">{hc.spotlightSub}</p>
                </div>
                <button
                  onClick={() => setView('kelas')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#0F5132] px-4 py-2 text-xs font-semibold hover:bg-[#E8F1EC] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <span>{hc.spotlightCta}</span>
                  <ArrowRight className={`w-3.5 h-3.5 ${language === 'ar' ? 'rotate-180' : ''}`} />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {hc.spotlightItems.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-2xl bg-white/10 border border-white/15 p-3 space-y-1"
                  >
                    <p className="text-xs font-semibold text-white">{item.title}</p>
                    <p className="text-[11px] text-white/75 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Slide 4: Dukung Donasi Pengembangan iqra+ */}
          {heroSlide === 3 && (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2.5 max-w-2xl">
                <p className="text-xs font-medium text-[#F0D594]">{hc.donateEyebrow}</p>
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight leading-snug">
                  {hc.donateTitle}
                </h2>
                <p className="text-sm text-white/85 leading-relaxed">{hc.donateSub}</p>
                <ul className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-xs text-white/90">
                  {hc.donatePoints.map((pt) => (
                    <li key={pt} className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#F0D594] shrink-0" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                onClick={() => setDonationOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F0D594] text-[#241B07] px-5 py-3 text-xs sm:text-sm font-semibold hover:bg-[#F5E1B1] transition-colors whitespace-nowrap shrink-0 self-start lg:self-center"
              >
                <Heart className="w-4 h-4" />
                <span>{hc.donateCta}</span>
              </button>
            </div>
          )}

          {/* Slide 5: Perkembangan Terkini Aplikasi iqra+ */}
          {heroSlide === 4 && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <p className="text-xs font-medium text-[#9FD5DF]">{hc.updatesEyebrow}</p>
                  <h2 className="text-xl sm:text-2xl font-semibold tracking-tight leading-snug">
                    {hc.updatesTitle}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/80">{hc.updatesSub}</p>
                </div>
                <button
                  onClick={() => setView('kelas')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#0F5132] px-4 py-2 text-xs font-semibold hover:bg-[#E8F1EC] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <span>{hc.updatesCta}</span>
                  <ArrowRight className={`w-3.5 h-3.5 ${language === 'ar' ? 'rotate-180' : ''}`} />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {hc.updates.map((u) => (
                  <div
                    key={u.label}
                    className="rounded-2xl bg-white/10 border border-white/15 p-3 space-y-1"
                  >
                    <p className="text-[11px] font-semibold text-[#9FD5DF]">{u.label}</p>
                    <p className="text-[11px] text-white/85 leading-relaxed">{u.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Slide Progress Dots */}
          <div className="flex items-center gap-1.5 pt-1">
            {Array.from({ length: HERO_SLIDE_COUNT }).map((_, idx) => (
              <button
                key={idx}
                onClick={() => setHeroSlide(idx)}
                aria-label={hc.tabs[idx]}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  heroSlide === idx ? 'w-8 bg-white' : 'w-2 bg-white/30 hover:bg-white/55'
                }`}
              />
            ))}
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

          {/* Slide Body */}
          {activeSlide === 0 ? (
            <div className="space-y-4 transition-opacity duration-300">
              <div className="flex items-center justify-between text-xs text-[#5E6E66] dark:text-[#8FA097]">
                <span className="font-medium text-[#0F5132] dark:text-[#7BC49A]">{d.dailyVerseTab}</span>
                <span>QS. {dailyVerse.surahName} : {dailyVerse.ayahNumber}</span>
              </div>
              <p dir="rtl" className="font-arabic text-2xl sm:text-3xl text-right leading-[2.2] text-[#17211C] dark:text-[#EEF2EE]">
                {dailyVerse.arabic}{' '}
                <span className="text-[#A67C35] dark:text-[#DFC27D] text-2xl select-none">
                  {formatAyahMarker(dailyVerse.ayahNumber)}
                </span>
              </p>
              <p className="text-sm text-[#3F4D46] dark:text-[#B8C7BF] leading-relaxed">
                &ldquo;{dailyVerse.translation}&rdquo;
              </p>
            </div>
          ) : (
            <div className="space-y-3.5 transition-opacity duration-300">
              <div className="flex items-center justify-between gap-2 text-xs text-[#5E6E66] dark:text-[#8FA097]">
                <span className="font-medium text-[#0F5132] dark:text-[#7BC49A]">
                  {dailyDoa.category} · {dailyDoa.title}
                </span>
                <button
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
          )}

          {/* Slide Footer: Dots + Action Link */}
          <div className="pt-4 border-t border-[#ECEFEC] dark:border-[#1E2823] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {[0, 1].map((idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveSlide(idx as 0 | 1)}
                  aria-label={idx === 0 ? d.dailyVerseTab : d.dailyDoaTab}
                  className={`h-1.5 rounded-full transition-all ${
                    activeSlide === idx
                      ? 'w-6 bg-[#0F5132] dark:bg-[#7BC49A]'
                      : 'w-2 bg-[#CBD4CE] dark:bg-[#2F3D36]'
                  }`}
                />
              ))}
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
