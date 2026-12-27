import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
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
  X,
} from 'lucide-react';
import { useApp, type AppView, type IbadahTool } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { DAILY_TADABBUR_VERSES } from '../data/quranOffline';
import { getHijriDisplay, getNextPrayer, getNextRamadhanCountdown } from '../lib/prayerTimes';
import { TALIM_LESSONS } from '../data/talimLessons';
import { DOA_LIST } from '../data/worshipData';
import { STRINGS } from '../lib/i18n';

const HERO_IMG = '/src/assets/images/hero_iqraplus_arch_1798388940264.jpg';
const SUPPORT_EMAIL = 'iqraplusapp@gmail.com';
const SUPPORT_TIERS = [
  { id: 't1', idr: 'Rp 25.000', usd: '$2', ar: '٢٥ ألف روبية' },
  { id: 't2', idr: 'Rp 50.000', usd: '$5', ar: '٥٠ ألف روبية' },
  { id: 't3', idr: 'Rp 100.000', usd: '$10', ar: '١٠٠ ألف روبية' },
  { id: 't4', idr: 'Rp 250.000', usd: '$25', ar: '٢٥٠ ألف روبية' },
];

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
  } = useApp();

  const t = STRINGS[language];
  const d = t.dashboard;

  const [makkahTime, setMakkahTime] = useState('--:--');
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
      {/* Compact Welcome + Live Prayer Banner Card */}
      <section className="rounded-3xl overflow-hidden border border-[#E3E9E4] dark:border-[#212C27] bg-[#162720] text-white relative">
        <img
          src={HERO_IMG}
          alt="iqra+"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B2A1C]/95 via-[#0F3F29]/82 to-[#0B2A1C]/70" />

        <div className="relative p-5 sm:p-7 space-y-5">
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

          {/* Inline 5-Time Prayer Strip */}
          {prayerSchedule && (
            <div className="grid grid-cols-5 gap-2 pt-4 border-t border-white/15">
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
                {dailyVerse.arabic}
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
