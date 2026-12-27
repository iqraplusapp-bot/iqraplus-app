import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Compass, Feather, GraduationCap, Headphones, Layers, MapPin } from 'lucide-react';
import { useApp, type AppView, type IbadahTool } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { DAILY_TADABBUR_VERSES } from '../data/quranOffline';
import { getHijriDisplay, getNextPrayer } from '../lib/prayerTimes';
import { TALIM_LESSONS } from '../data/talimLessons';

const HERO_IMG = '/src/assets/images/hero_iqraplus_arch_1798388940264.jpg';
const MUSHAF_IMG = '/src/assets/images/card_quran_mushaf_1798388938787.jpg';
const COMPASS_IMG = '/src/assets/images/card_prayer_compass_1798388941174.jpg';

const CORE_PILLARS: { id: AppView; num: string; title: string; subtitle: string; desc: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'talim', num: '01', title: "Ta'lim", subtitle: 'Belajar Baca Interaktif', desc: 'Latihan hijaiyah, harokat, dan hukum tajwid bertahap Jilid 1–6 dengan kuis ringkas.', icon: GraduationCap },
  { id: 'tadarus', num: '02', title: 'Tadarus', subtitle: 'Khatam & AI Tahsin', desc: 'Setor bacaan harian, rencana khatam 30 juz, dan evaluasi makhraj berbantuan AI.', icon: Headphones },
  { id: 'tahfidz', num: '03', title: 'Tahfidz', subtitle: 'Hafalan & Murojaah', desc: 'Antrean murojaah bertahap, mode tutup-buka kata, dan latihan Susun Ayat.', icon: Layers },
  { id: 'tafhim', num: '04', title: 'Tafhim', subtitle: 'Mushaf 30 Juz & Tafsir', desc: 'Tafsir ringkas, penanda warna tajwid, kosakata kunci, dan akar kata ayat.', icon: BookOpen },
  { id: 'tadabbur', num: '05', title: 'Tadabbur', subtitle: 'Renungan & Jurnal Ayat', desc: 'Pertanyaan refleksi harian dan catatan pribadi yang tersimpan aman di awan.', icon: Feather },
];

const QUICK_IBADAH: { tool: IbadahTool; title: string; desc: string }[] = [
  { tool: 'jadwal', title: 'Jadwal Sholat', desc: 'Waktu lokal & Makkah' },
  { tool: 'kiblat', title: 'Arah Kiblat', desc: 'Kompas & jarak Ka\'bah' },
  { tool: 'sholat', title: 'Panduan Sholat', desc: 'Wajib, sunnah & safar' },
  { tool: 'doa', title: 'Doa Harian', desc: '9 kategori pilihan' },
  { tool: 'dzikir', title: 'Dzikir & Tasbih', desc: 'Pagi, petang & counter' },
  { tool: 'hadits', title: 'Kuis Hadits', desc: 'Uji wawasan perawi' },
  { tool: 'ramadhan', title: 'Ramadhan & Qadha', desc: 'Countdown & jadwal' },
  { tool: 'umroh', title: 'Panduan Umroh', desc: 'Manasik & Thawaf 7x' },
  { tool: 'jenazah', title: 'Panduan Jenazah', desc: '4 tahapan lengkap' },
];

export const HomeView: React.FC = () => {
  const { setView, setIbadahTool, setActiveSurah, lastReadSurah, lastReadAyah, xp, streakDays, city, prayerSchedule, talimProgress, tadarusLogs, tahfidzItems, journals } = useApp();
  const [makkahTime, setMakkahTime] = useState('');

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

  const lastSurahMeta = useMemo(() => SURAHS.find((s) => s.number === lastReadSurah) ?? SURAHS[0], [lastReadSurah]);
  const nextPrayer = prayerSchedule ? getNextPrayer(prayerSchedule) : null;
  const dailyVerse = DAILY_TADABBUR_VERSES[new Date().getDate() % DAILY_TADABBUR_VERSES.length];
  const completedLessons = Object.values(talimProgress).filter((l) => l.completed).length;
  const pagesLogged = tadarusLogs.reduce((acc, l) => acc + l.pagesRead, 0);

  return (
    <div className="space-y-12 pb-10">
      {/* Split Hero Section */}
      <section className="grid lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between py-2">
          <div>
            <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A] tracking-wide">
              {getHijriDisplay()} · {city.name}
            </p>
            <h1 className="mt-3 text-[clamp(2.1rem,4vw,3.4rem)] font-semibold leading-[1.12] tracking-tight text-[#17211C] dark:text-[#EEF2EE] [text-wrap:balance]">
              Ruang tenang untuk belajar, membaca, dan merenungi Al-Qur&apos;an.
            </h1>
            <p className="mt-4 text-base text-[#4F5E56] dark:text-[#A8B8AF] max-w-xl leading-relaxed">
              Mulai dari huruf hijaiyah hingga setoran AI tahsin, murojaah bertahap, tafsir 30 juz, dan jurnal tadabbur dalam satu aplikasi PWA yang tetap nyaman saat offline.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              onClick={() => {
                setActiveSurah(lastReadSurah);
                setView('tafhim');
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-5 py-3 text-sm font-medium text-white hover:bg-[#0B3E26] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Lanjut QS. {lastSurahMeta.name} : {lastReadAyah}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setView('tadarus')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] px-5 py-3 text-sm font-medium text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Buka AI Tahsin</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden bg-[#1D2B24] min-h-[280px]">
          <img
            src={HERO_IMG}
            alt="Arsitektur paviliun belajar Islam dengan cahaya pagi"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover lg:h-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-white/80">
                  {nextPrayer ? `Waktu berikutnya · ${nextPrayer.name}` : `Jadwal Sholat ${city.name}`}
                </p>
                <p className="mt-1 text-2xl font-mono font-semibold tabular-nums">
                  {nextPrayer ? nextPrayer.time : '--:--'}
                </p>
                {nextPrayer && (
                  <p className="text-xs text-white/75 mt-0.5">{nextPrayer.remainingText}</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-white/80">Makkah (AST)</p>
                <p className="mt-1 text-xl font-mono font-medium tabular-nums">{makkahTime || '--:--'}</p>
                <button
                  onClick={() => {
                    setIbadahTool('jadwal');
                    setView('ibadah');
                  }}
                  className="mt-1 text-xs underline underline-offset-4 text-white/90 hover:text-white"
                >
                  Lihat jadwal
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Progress Summary Row (unboxed, hairline divider, tabular-nums) */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-6 border-y border-[#DCE3DD] dark:border-[#24302A] py-6">
        <div>
          <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Total XP · Konsistensi</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
            {xp} <span className="text-sm font-sans font-normal text-[#5E6E66] dark:text-[#8FA097]">XP</span>
          </p>
          <p className="mt-0.5 text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">{streakDays} hari beruntun</p>
        </div>
        <div>
          <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Pelajaran Ta&apos;lim</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
            {completedLessons}/{TALIM_LESSONS.length}
          </p>
          <p className="mt-0.5 text-xs text-[#5E6E66] dark:text-[#8FA097]">Jilid 1 hingga 6</p>
        </div>
        <div>
          <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Tadarus Tercatat</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
            {pagesLogged.toFixed(1)} <span className="text-sm font-sans font-normal text-[#5E6E66] dark:text-[#8FA097]">hlm</span>
          </p>
          <p className="mt-0.5 text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">{tadarusLogs.length} setoran</p>
        </div>
        <div>
          <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Tahfidz &amp; Jurnal</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
            {tahfidzItems.length} <span className="text-sm font-sans font-normal text-[#5E6E66] dark:text-[#8FA097]">ayat</span>
          </p>
          <p className="mt-0.5 text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">{journals.length} catatan tadabbur</p>
        </div>
      </section>

      {/* 5 Core Pillars */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
              Lima pilar belajar iqra+
            </h2>
            <p className="mt-1 text-sm text-[#4F5E56] dark:text-[#9FB0A7]">
              Alur terpadu dari belajar membaca, memperbaiki tajwid, menghafal, memahami makna, hingga merenungkan ayat.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {CORE_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <button
                key={pillar.id}
                onClick={() => setView(pillar.id)}
                className="group text-left rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 hover:border-[#0F5132] dark:hover:border-[#4E9F72] transition-colors flex flex-col justify-between min-h-[190px]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                      {pillar.num}. {pillar.subtitle}
                    </span>
                    <Icon className="w-5 h-5 text-[#0F5132] dark:text-[#7BC49A]" />
                  </div>
                  <h3 className="mt-4 text-xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#4F5E56] dark:text-[#9FB0A7] leading-relaxed">
                    {pillar.desc}
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#0F5132] dark:text-[#7BC49A] group-hover:translate-x-0.5 transition-transform">
                  <span>Mulai</span>
                  <ArrowRight className="w-4 h-4" />
                </span>
              </button>
            );
          })}

          {/* Featured Editorial Card for Daily Tadabbur */}
          <div className="rounded-2xl bg-[#0F5132] text-white p-6 flex flex-col justify-between min-h-[190px]">
            <div>
              <p className="text-xs text-white/75">
                Ayat Renungan Hari Ini · QS. {dailyVerse.surahName} : {dailyVerse.ayahNumber}
              </p>
              <p className="mt-4 font-arabic text-2xl text-right leading-[2]">
                {dailyVerse.arabic}
              </p>
              <p className="mt-2 text-sm text-white/90 leading-relaxed">
                &ldquo;{dailyVerse.translation}&rdquo;
              </p>
            </div>
            <button
              onClick={() => setView('tadabbur')}
              className="mt-5 self-start inline-flex items-center gap-1.5 text-sm font-medium text-white underline underline-offset-4 hover:text-white/85"
            >
              <span>Tulis jurnal refleksi</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Editorial Visual Feature Strip + Supporting Worship Tools */}
      <section className="grid lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-5 grid sm:grid-cols-2 lg:grid-cols-1 gap-5">
          <button
            onClick={() => setView('tafhim')}
            className="group relative rounded-2xl overflow-hidden min-h-[180px] text-left bg-[#1D2B24]"
          >
            <img src={MUSHAF_IMG} alt="Mushaf Al-Qur'an terbuka di atas rehal kayu" referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
              <p className="text-xs text-white/80">114 Surah · 30 Juz</p>
              <p className="mt-1 text-lg font-semibold">Mushaf &amp; Tafsir Ringkas</p>
            </div>
          </button>

          <button
            onClick={() => {
              setIbadahTool('kiblat');
              setView('ibadah');
            }}
            className="group relative rounded-2xl overflow-hidden min-h-[180px] text-left bg-[#1D2B24]"
          >
            <img src={COMPASS_IMG} alt="Kompas kuningan arah kiblat dan tasbih kayu zaitun" referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
              <p className="text-xs text-white/80 inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> {city.name}
              </p>
              <p className="mt-1 text-lg font-semibold">Arah Kiblat &amp; Tasbih Digital</p>
            </div>
          </button>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                Panduan ibadah &amp; amalan harian
              </h2>
              <button
                onClick={() => setView('ibadah')}
                className="text-sm font-medium text-[#0F5132] dark:text-[#7BC49A] hover:underline whitespace-nowrap shrink-0"
              >
                Lihat semua
              </button>
            </div>
            <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-b border-[#DCE3DD] dark:border-[#24302A]">
              {QUICK_IBADAH.map((item) => (
                <button
                  key={item.tool}
                  onClick={() => {
                    setIbadahTool(item.tool);
                    setView('ibadah');
                  }}
                  className="w-full py-3.5 px-2 flex items-center justify-between gap-4 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Compass className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
                    <span className="font-medium text-sm text-[#17211C] dark:text-[#EEF2EE] truncate">
                      {item.title}
                    </span>
                  </div>
                  <span className="text-xs text-[#5E6E66] dark:text-[#8FA097] whitespace-nowrap shrink-0">
                    {item.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
