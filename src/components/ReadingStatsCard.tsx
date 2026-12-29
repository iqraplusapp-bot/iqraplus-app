import React, { useMemo } from 'react';
import { Award, BookOpen, CheckCircle2, Flame, Sparkles, Star, Trophy } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { AppLanguage } from '../lib/i18n';

const COPY: Record<
  AppLanguage,
  {
    title: string;
    subtitle: string;
    totalPages: string;
    activeDays: string;
    badgesTitle: string;
    less: string;
    more: string;
    unlocked: string;
    pagesUnit: string;
    badges: {
      firstPage: [string, string];
      streak7: [string, string];
      streak30: [string, string];
      juz1: [string, string];
      khatam: [string, string];
      scholar: [string, string];
    };
  }
> = {
  id: {
    title: 'Aktivitas Baca 30 Hari & Lencana',
    subtitle: 'Pantau konsistensi tilawah harian Anda dan raih pencapaian belajar Al-Qur\'an.',
    totalPages: 'Total halaman (30 hari)',
    activeDays: 'Hari aktif',
    badgesTitle: 'Lencana Pencapaian',
    less: 'Sedikit',
    more: 'Banyak',
    unlocked: 'terbuka',
    pagesUnit: 'hlm',
    badges: {
      firstPage: ['Langkah Pertama', 'Catat 1 halaman tilawah'],
      streak7: ['Istiqomah 7 Hari', 'Capai streak 7 hari'],
      streak30: ['Istiqomah 30 Hari', 'Capai streak 30 hari'],
      juz1: ['1 Juz Tuntas', 'Baca total 20+ halaman'],
      khatam: ['Khatam 30 Juz', 'Capai 604 halaman'],
      scholar: ['Penuntut Ilmu', '3+ jurnal atau 5+ Tahfidz'],
    },
  },
  en: {
    title: '30-Day Reading Heatmap & Badges',
    subtitle: "Track your daily Qur'an consistency and unlock study milestones.",
    totalPages: 'Total pages (30 days)',
    activeDays: 'Active days',
    badgesTitle: 'Milestone Badges',
    less: 'Less',
    more: 'More',
    unlocked: 'unlocked',
    pagesUnit: 'pg',
    badges: {
      firstPage: ['First Step', 'Log 1 reading page'],
      streak7: ['7-Day Streak', 'Reach a 7-day streak'],
      streak30: ['30-Day Streak', 'Reach a 30-day streak'],
      juz1: ['1 Juz Complete', 'Read 20+ total pages'],
      khatam: ['Full Khatam', 'Complete 604 pages'],
      scholar: ['Dedicated Learner', '3+ journals or 5+ Tahfidz'],
    },
  },
  ar: {
    title: 'خريطة التلاوة (٣٠ يوماً) والأوسمة',
    subtitle: 'تابع استمرارية تلاوتك اليومية وافتح أوسمة الإنجاز.',
    totalPages: 'إجمالي الصفحات (٣٠ يوماً)',
    activeDays: 'أيام النشاط',
    badgesTitle: 'أوسمة الإنجاز',
    less: 'أقل',
    more: 'أكثر',
    unlocked: 'مفتوح',
    pagesUnit: 'ص',
    badges: {
      firstPage: ['الخطوة الأولى', 'سجّل صفحة تلاوة واحدة'],
      streak7: ['ثبات ٧ أيام', 'تحقيق سلسلة ٧ أيام'],
      streak30: ['ثبات ٣٠ يوماً', 'تحقيق سلسلة ٣٠ يوماً'],
      juz1: ['إتمام جزء', 'قراءة ٢٠+ صفحة'],
      khatam: ['ختم القرآن', 'إتمام ٦٠٤ صفحات'],
      scholar: ['طالب علم', '٣+ تدوينات أو ٥+ حفظ'],
    },
  },
};

function heatCellClass(pages: number): string {
  if (pages <= 0) return 'bg-[#E9EEEA] dark:bg-[#1B2420]';
  if (pages < 2) return 'bg-[#B9DEC8] dark:bg-[#1D4B34]';
  if (pages < 5) return 'bg-[#6DB88C] dark:bg-[#2A724E]';
  if (pages < 10) return 'bg-[#2C8456] dark:bg-[#3EA36F]';
  return 'bg-[#0F5132] dark:bg-[#7BC49A]';
}

export const ReadingStatsCard: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { language, tadarusLogs, streakDays, journals, tahfidzItems, talimProgress } = useApp();
  const c = COPY[language];

  const { days30, total30, activeDaysCount, allTimePages } = useMemo(() => {
    const byDate: Record<string, number> = {};
    let totalAll = 0;
    for (const log of tadarusLogs) {
      byDate[log.dateKey] = (byDate[log.dateKey] ?? 0) + (Number(log.pagesRead) || 0);
      totalAll += Number(log.pagesRead) || 0;
    }

    const list: { dateKey: string; label: string; pages: number }[] = [];
    const now = new Date();
    let sum30 = 0;
    let activeCount = 0;
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dateKey = d.toISOString().slice(0, 10);
      const pages = byDate[dateKey] ?? 0;
      sum30 += pages;
      if (pages > 0) activeCount += 1;
      list.push({
        dateKey,
        label: `${d.getDate()}/${d.getMonth() + 1}`,
        pages,
      });
    }
    return {
      days30: list,
      total30: sum30,
      activeDaysCount: activeCount,
      allTimePages: totalAll,
    };
  }, [tadarusLogs]);

  const completedTalim = useMemo(
    () => Object.values(talimProgress).filter((p) => p.completed).length,
    [talimProgress]
  );

  const badges = useMemo(
    () => [
      {
        id: 'firstPage',
        label: c.badges.firstPage[0],
        hint: c.badges.firstPage[1],
        unlocked: allTimePages >= 1,
        icon: BookOpen,
      },
      {
        id: 'streak7',
        label: c.badges.streak7[0],
        hint: c.badges.streak7[1],
        unlocked: streakDays >= 7,
        icon: Flame,
      },
      {
        id: 'streak30',
        label: c.badges.streak30[0],
        hint: c.badges.streak30[1],
        unlocked: streakDays >= 30,
        icon: Star,
      },
      {
        id: 'juz1',
        label: c.badges.juz1[0],
        hint: c.badges.juz1[1],
        unlocked: allTimePages >= 20,
        icon: Award,
      },
      {
        id: 'khatam',
        label: c.badges.khatam[0],
        hint: c.badges.khatam[1],
        unlocked: allTimePages >= 604,
        icon: Trophy,
      },
      {
        id: 'scholar',
        label: c.badges.scholar[0],
        hint: c.badges.scholar[1],
        unlocked: journals.length >= 3 || tahfidzItems.length >= 5 || completedTalim >= 3,
        icon: Sparkles,
      },
    ],
    [c, allTimePages, streakDays, journals.length, tahfidzItems.length, completedTalim]
  );

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return (
    <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.title}</h2>
          <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] mt-0.5">{c.subtitle}</p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div>
            <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.totalPages}</p>
            <p className="font-mono text-sm font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
              {total30.toFixed(1)} {c.pagesUnit}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.activeDays}</p>
            <p className="font-mono text-sm font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
              {activeDaysCount} / 30
            </p>
          </div>
        </div>
      </div>

      {/* 30-day Reading Heatmap Grid */}
      <div className="space-y-2">
        <div className="grid grid-cols-10 sm:grid-cols-[repeat(15,minmax(0,1fr))] gap-1.5">
          {days30.map((d) => (
            <div
              key={d.dateKey}
              title={`${d.dateKey}: ${d.pages.toFixed(1)} ${c.pagesUnit}`}
              className={`aspect-square rounded-md transition-transform hover:scale-110 ${heatCellClass(d.pages)}`}
              aria-label={`${d.dateKey}: ${d.pages.toFixed(1)} ${c.pagesUnit}`}
            />
          ))}
        </div>
        <div className="flex items-center justify-between text-[10px] text-[#5E6E66] dark:text-[#8FA097]">
          <span className="font-mono tabular-nums">{days30[0]?.label}</span>
          <div className="inline-flex items-center gap-1">
            <span>{c.less}</span>
            <span className="w-2.5 h-2.5 rounded-xs bg-[#E9EEEA] dark:bg-[#1B2420]" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#B9DEC8] dark:bg-[#1D4B34]" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#6DB88C] dark:bg-[#2A724E]" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#2C8456] dark:bg-[#3EA36F]" />
            <span className="w-2.5 h-2.5 rounded-xs bg-[#0F5132] dark:bg-[#7BC49A]" />
            <span>{c.more}</span>
          </div>
          <span className="font-mono tabular-nums">{days30[days30.length - 1]?.label}</span>
        </div>
      </div>

      {/* Milestone Badges */}
      <div className="space-y-2.5 pt-2 border-t border-[#E6ECE7] dark:border-[#1E2823]">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.badgesTitle}</p>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
            {unlockedCount}/{badges.length} {c.unlocked}
          </span>
        </div>
        <div className={`grid grid-cols-2 ${compact ? 'sm:grid-cols-3 lg:grid-cols-6' : 'sm:grid-cols-3'} gap-2.5`}>
          {badges.map((b) => {
            const Icon = b.icon;
            return (
              <div
                key={b.id}
                className={`rounded-2xl border p-3 flex items-start gap-2.5 transition-colors ${
                  b.unlocked
                    ? 'border-[#C6DDD0] dark:border-[#264A38] bg-[#F1F8F3] dark:bg-[#152820]'
                    : 'border-[#E6ECE7] dark:border-[#1E2823] bg-[#FAFBF9] dark:bg-[#0F1512] opacity-65'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    b.unlocked
                      ? 'bg-[#0F5132] text-white'
                      : 'bg-[#E3E9E4] dark:bg-[#1F2A25] text-[#5E6E66] dark:text-[#8FA097]'
                  }`}
                >
                  {b.unlocked ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
                    {b.label}
                  </p>
                  <p className="text-[10px] text-[#5E6E66] dark:text-[#8FA097] leading-snug">{b.hint}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
