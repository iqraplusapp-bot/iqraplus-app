import React, { useMemo, useState } from 'react';
import { Copy, Download, Pencil, Search, Trash2 } from 'lucide-react';
import { useApp, type JournalEntryData } from '../contexts/AppContext';
import { DAILY_TADABBUR_VERSES } from '../data/quranOffline';
import { SURAHS } from '../data/surahs';
import { formatAyahMarker } from '../lib/tajwid';

const COPY = {
  id: {
    eyebrow: '05. Tadabbur',
    title: 'Renungan Harian & Jurnal Ayat',
    subtitle: 'Hentikan sejenak rutinitas, renungi pesan ayat hari ini, lalu abadikan komitmen amal pribadi Anda.',
    todayPrompt: 'Prompt Hari Ini',
    editHeading: 'Edit Catatan Jurnal',
    newHeading: 'Tulis Refleksi Baru',
    titlePlaceholder: 'Judul singkat renungan...',
    reflectionPlaceholder: 'Tuliskan pesan yang menyentuh hati Anda...',
    actionPlaceholder: 'Langkah amal kecil hari ini (opsional)',
    updateBtn: 'Perbarui Catatan',
    saveBtn: 'Simpan Jurnal',
    cancelBtn: 'Batal',
    archiveTitle: 'Arsip Jurnal',
    all: 'Semua',
    empty: 'Belum ada catatan refleksi untuk filter ini.',
    copied: 'Refleksi disalin.',
    actionPrefix: 'Langkah amal:',
    copyAria: 'Salin',
    editAria: 'Edit',
    deleteAria: 'Hapus',
    moods: {
      syukur: 'Syukur',
      tenang: 'Tenang',
      muhasabah: 'Muhasabah',
      harapan: 'Harapan',
      sabar: 'Sabar',
    },
  },
  en: {
    eyebrow: '05. Tadabbur',
    title: 'Daily Reflection & Ayah Journal',
    subtitle: "Pause your routine, reflect on today's verse, and record one practical personal commitment.",
    todayPrompt: "Today's Prompt",
    editHeading: 'Edit Journal Entry',
    newHeading: 'Write New Reflection',
    titlePlaceholder: 'Short reflection title...',
    reflectionPlaceholder: 'Write what resonated with your heart...',
    actionPlaceholder: 'Small action step for today (optional)',
    updateBtn: 'Update Entry',
    saveBtn: 'Save Journal',
    cancelBtn: 'Cancel',
    archiveTitle: 'Journal Archive',
    all: 'All',
    empty: 'No reflection entries for this filter yet.',
    copied: 'Reflection copied.',
    actionPrefix: 'Action step:',
    copyAria: 'Copy',
    editAria: 'Edit',
    deleteAria: 'Delete',
    moods: {
      syukur: 'Gratitude',
      tenang: 'Calm',
      muhasabah: 'Self-check',
      harapan: 'Hope',
      sabar: 'Patience',
    },
  },
  ar: {
    eyebrow: '٠٥. التدبّر',
    title: 'تأملات يومية ومفكرة الآيات',
    subtitle: 'توقّف قليلاً، وتدبّر رسالة آية اليوم، ثم دوّن خطوة عملية قريبة من قلبك.',
    todayPrompt: 'تأمل اليوم',
    editHeading: 'تعديل التدوينة',
    newHeading: 'كتابة تأمل جديد',
    titlePlaceholder: 'عنوان مختصر للتأمل...',
    reflectionPlaceholder: 'دوّن المعنى الذي لامس قلبك...',
    actionPlaceholder: 'خطوة عمل يسيرة لليوم (اختياري)',
    updateBtn: 'تحديث التدوينة',
    saveBtn: 'حفظ التدوينة',
    cancelBtn: 'إلغاء',
    archiveTitle: 'أرشيف المفكرة',
    all: 'الكل',
    empty: 'لا توجد تدوينات مطابقة لهذا التصنيف بعد.',
    copied: 'تم نسخ التأمل.',
    actionPrefix: 'خطوة العمل:',
    copyAria: 'نسخ',
    editAria: 'تعديل',
    deleteAria: 'حذف',
    moods: {
      syukur: 'شكر',
      tenang: 'سكينة',
      muhasabah: 'محاسبة',
      harapan: 'رجاء',
      sabar: 'صبر',
    },
  },
} as const;

const MOOD_KEYS: JournalEntryData['mood'][] = ['syukur', 'tenang', 'muhasabah', 'harapan', 'sabar'];
const MOOD_BAR_CLASS: Record<JournalEntryData['mood'], string> = {
  syukur: 'bg-emerald-600 dark:bg-emerald-400',
  tenang: 'bg-teal-600 dark:bg-teal-400',
  muhasabah: 'bg-indigo-600 dark:bg-indigo-400',
  harapan: 'bg-amber-500 dark:bg-amber-400',
  sabar: 'bg-sky-600 dark:bg-sky-400',
};

export const TadabburView: React.FC = () => {
  const { language, journals, saveJournal, deleteJournal, addXp, showToast } = useApp();
  const c = COPY[language];
  const daily = DAILY_TADABBUR_VERSES[new Date().getDate() % DAILY_TADABBUR_VERSES.length];

  const [filterMood, setFilterMood] = useState<'all' | JournalEntryData['mood']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [surahNumber, setSurahNumber] = useState(daily.surahNumber);
  const [ayahNumber, setAyahNumber] = useState(daily.ayahNumber);
  const [title, setTitle] = useState('');
  const [mood, setMood] = useState<JournalEntryData['mood']>('tenang');
  const [reflection, setReflection] = useState('');
  const [actionStep, setActionStep] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !reflection.trim()) return;
    const m = SURAHS.find((s) => s.number === surahNumber) ?? SURAHS[0];
    await saveJournal(
      {
        surahNumber: m.number,
        surahName: m.name,
        ayahNumber: Math.max(1, Math.min(m.ayahCount, ayahNumber)),
        title: title.trim(),
        mood,
        reflection: reflection.trim(),
        actionStep: actionStep.trim() || undefined,
      },
      editingId ?? undefined
    );
    if (!editingId) await addXp(15);
    setEditingId(null);
    setTitle('');
    setReflection('');
    setActionStep('');
  };

  const startEdit = (entry: JournalEntryData) => {
    setEditingId(entry.id);
    setSurahNumber(entry.surahNumber);
    setAyahNumber(entry.ayahNumber);
    setTitle(entry.title);
    setMood(entry.mood);
    setReflection(entry.reflection);
    setActionStep(entry.actionStep ?? '');
  };

  const moodCounts = useMemo(() => {
    const counts: Record<JournalEntryData['mood'], number> = {
      syukur: 0,
      tenang: 0,
      muhasabah: 0,
      harapan: 0,
      sabar: 0,
    };
    for (const j of journals) counts[j.mood] += 1;
    return counts;
  }, [journals]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return journals.filter((j) => {
      if (filterMood !== 'all' && j.mood !== filterMood) return false;
      if (!q) return true;
      return (
        j.title.toLowerCase().includes(q) ||
        j.reflection.toLowerCase().includes(q) ||
        (j.actionStep ?? '').toLowerCase().includes(q) ||
        j.surahName.toLowerCase().includes(q)
      );
    });
  }, [journals, filterMood, searchQuery]);

  const handleExportMarkdown = () => {
    const items = filtered.length > 0 ? filtered : journals;
    if (items.length === 0) return;
    const lines = [
      `# ${c.title} — iqra+`,
      '',
      ...items.flatMap((j) => [
        `## ${j.title}`,
        `- **Ayat**: QS. ${j.surahName} : ${j.ayahNumber}`,
        `- **Mood**: ${c.moods[j.mood]}`,
        ...(j.dateDisplay ? [`- **Tanggal**: ${j.dateDisplay}`] : []),
        '',
        j.reflection,
        ...(j.actionStep ? ['', `> ${c.actionPrefix} ${j.actionStep}`] : []),
        '',
        '---',
        '',
      ]),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iqraplus-tadabbur-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(
      language === 'en'
        ? 'Journal exported as Markdown.'
        : language === 'ar'
          ? 'تم تصدير المفكرة بصيغة Markdown.'
          : 'Jurnal diekspor ke Markdown.'
    );
  };

  return (
    <div className="space-y-8 pb-10">
      <div>
        <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">{c.eyebrow}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
          {c.title}
        </h1>
        <p className="mt-1.5 text-sm text-[#4F5E56] dark:text-[#9FB0A7]">{c.subtitle}</p>
      </div>

      {/* Daily Verse Prompt */}
      <section className="rounded-2xl bg-[#0F5132] text-white p-6 sm:p-8 space-y-4">
        <p className="text-xs text-white/75">
          {c.todayPrompt} · QS. {daily.surahName} : {daily.ayahNumber}
        </p>
        <p dir="rtl" className="font-arabic text-3xl sm:text-4xl text-right leading-[2.2]">
          {daily.arabic}{' '}
          <span className="text-[#F0D594] text-2xl sm:text-3xl select-none">
            {formatAyahMarker(daily.ayahNumber)}
          </span>
        </p>
        <p className="text-base text-white/95">&ldquo;{daily.translation}&rdquo;</p>
        <p className="text-sm text-white/80 pt-2 border-t border-white/15">{daily.prompt}</p>
      </section>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Editor */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
            {editingId ? c.editHeading : c.newHeading}
          </h2>

          <div className="grid grid-cols-3 gap-3">
            <select
              value={surahNumber}
              onChange={(e) => setSurahNumber(Number(e.target.value))}
              className="col-span-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm"
            >
              {SURAHS.map((s) => (
                <option key={s.number} value={s.number}>
                  {s.number}. {s.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={286}
              value={ayahNumber}
              onChange={(e) => setAyahNumber(Number(e.target.value))}
              className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>

          <input
            type="text"
            required
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={c.titlePlaceholder}
            className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-sm"
          />

          <div className="flex flex-wrap gap-1.5">
            {MOOD_KEYS.map((key) => (
              <button
                type="button"
                key={key}
                onClick={() => setMood(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  mood === key
                    ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'border-[#DCE3DD] dark:border-[#24302A] text-[#4F5E56] dark:text-[#9FB0A7]'
                }`}
              >
                {c.moods[key]}
              </button>
            ))}
          </div>

          <textarea
            rows={4}
            required
            maxLength={2000}
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder={c.reflectionPlaceholder}
            className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm leading-relaxed"
          />

          <input
            type="text"
            maxLength={500}
            value={actionStep}
            onChange={(e) => setActionStep(e.target.value)}
            placeholder={c.actionPlaceholder}
            className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-sm"
          />

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] transition-colors"
            >
              {editingId ? c.updateBtn : c.saveBtn}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setTitle('');
                  setReflection('');
                  setActionStep('');
                }}
                className="px-4 py-2.5 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm"
              >
                {c.cancelBtn}
              </button>
            )}
          </div>
        </form>

        {/* Journal Feed */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              {c.archiveTitle} ({filtered.length})
            </h2>
            <div className="flex items-center gap-2">
              {journals.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-medium text-[#0F5132] dark:text-[#7BC49A] hover:bg-[#E8F1EC] dark:hover:bg-[#173024] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Export' : language === 'ar' ? 'تصدير' : 'Ekspor'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Search & Mood Distribution Chart */}
          <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#5E6E66] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  language === 'en'
                    ? 'Search title, surah, reflection, or action step...'
                    : language === 'ar'
                      ? 'ابحث في العنوان أو السورة أو التأمل...'
                      : 'Cari judul, surah, refleksi, atau langkah amal...'
                }
                className="w-full rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0D1210] ps-9 pe-3 py-2 text-xs sm:text-sm"
              />
            </div>

            {journals.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {MOOD_KEYS.map((key) => {
                  const count = moodCounts[key];
                  const pct = journals.length > 0 ? Math.round((count / journals.length) * 100) : 0;
                  const active = filterMood === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilterMood(active ? 'all' : key)}
                      className={`w-full flex items-center gap-2.5 text-[11px] rounded-lg px-1.5 py-1 transition-colors ${
                        active ? 'bg-[#E8F1EC] dark:bg-[#173024]' : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <span className="w-20 text-start font-medium text-[#3F4D46] dark:text-[#B8C7BF] truncate">
                        {c.moods[key]}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-[#ECEFEC] dark:bg-[#1E2823] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${MOOD_BAR_CLASS[key]}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-12 text-end font-mono tabular-nums text-[#5E6E66] dark:text-[#8FA097]">
                        {count} ({pct}%)
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E] w-fit">
            <button
              onClick={() => setFilterMood('all')}
              className={`px-2.5 py-1 text-xs rounded-md ${
                filterMood === 'all' ? 'bg-white dark:bg-[#0D1210] shadow-sm font-medium' : 'text-[#4F5E56]'
              }`}
            >
              {c.all}
            </button>
            {MOOD_KEYS.map((key) => (
              <button
                key={key}
                onClick={() => setFilterMood(key)}
                className={`px-2.5 py-1 text-xs rounded-md ${
                  filterMood === key ? 'bg-white dark:bg-[#0D1210] shadow-sm font-medium' : 'text-[#4F5E56]'
                }`}
              >
                {c.moods[key]}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center text-sm text-[#5E6E66] dark:text-[#8FA097]">
              {c.empty}
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((j) => (
                <article
                  key={j.id}
                  className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                        QS. {j.surahName} : {j.ayahNumber} · {c.moods[j.mood]}
                        {j.dateDisplay ? ` · ${j.dateDisplay}` : ''}
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                        {j.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(
                            `${j.title}\nQS. ${j.surahName}:${j.ayahNumber}\n\n${j.reflection}`
                          );
                          showToast(c.copied);
                        }}
                        aria-label={c.copyAria}
                        className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => startEdit(j)}
                        aria-label={c.editAria}
                        className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => deleteJournal(j.id)}
                        aria-label={c.deleteAria}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-[#3F4D46] dark:text-[#B8C7BF] leading-relaxed whitespace-pre-line">
                    {j.reflection}
                  </p>
                  {j.actionStep && (
                    <p className="text-xs text-[#0F5132] dark:text-[#7BC49A] pt-2 border-t border-[#ECEFEC] dark:border-[#1E2823]">
                      {c.actionPrefix} {j.actionStep}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
