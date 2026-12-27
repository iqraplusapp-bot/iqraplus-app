import React, { useState } from 'react';
import { Trash2, Copy, Pencil } from 'lucide-react';
import { useApp, type JournalEntryData } from '../contexts/AppContext';
import { DAILY_TADABBUR_VERSES } from '../data/quranOffline';
import { SURAHS } from '../data/surahs';
import { formatAyahMarker } from '../lib/tajwid';

const MOODS: { key: JournalEntryData['mood']; label: string }[] = [
  { key: 'syukur', label: 'Syukur' },
  { key: 'tenang', label: 'Tenang' },
  { key: 'muhasabah', label: 'Muhasabah' },
  { key: 'harapan', label: 'Harapan' },
  { key: 'sabar', label: 'Sabar' },
];

export const TadabburView: React.FC = () => {
  const { journals, saveJournal, deleteJournal, addXp, showToast } = useApp();
  const daily = DAILY_TADABBUR_VERSES[new Date().getDate() % DAILY_TADABBUR_VERSES.length];

  const [filterMood, setFilterMood] = useState<'all' | JournalEntryData['mood']>('all');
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

  const filtered = filterMood === 'all' ? journals : journals.filter((j) => j.mood === filterMood);

  return (
    <div className="space-y-8 pb-10">
      <div>
        <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">05. Tadabbur</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
          Renungan Harian &amp; Jurnal Ayat
        </h1>
        <p className="mt-1.5 text-sm text-[#4F5E56] dark:text-[#9FB0A7]">
          Hentikan sejenak rutinitas, renungi pesan ayat hari ini, lalu abadikan komitmen amal pribadi Anda.
        </p>
      </div>

      {/* Daily Verse Prompt */}
      <section className="rounded-2xl bg-[#0F5132] text-white p-6 sm:p-8 space-y-4">
        <p className="text-xs text-white/75">
          Prompt Hari Ini · QS. {daily.surahName} : {daily.ayahNumber}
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
            {editingId ? 'Edit Catatan Jurnal' : 'Tulis Refleksi Baru'}
          </h2>

          <div className="grid grid-cols-3 gap-3">
            <select
              value={surahNumber}
              onChange={(e) => setSurahNumber(Number(e.target.value))}
              className="col-span-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm"
            >
              {SURAHS.map((s) => (
                <option key={s.number} value={s.number}>{s.number}. {s.name}</option>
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
            placeholder="Judul singkat renungan..."
            className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-sm"
          />

          <div className="flex flex-wrap gap-1.5">
            {MOODS.map((m) => (
              <button
                type="button"
                key={m.key}
                onClick={() => setMood(m.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  mood === m.key
                    ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'border-[#DCE3DD] dark:border-[#24302A] text-[#4F5E56] dark:text-[#9FB0A7]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <textarea
            rows={4}
            required
            maxLength={2000}
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder="Tuliskan pesan yang menyentuh hati Anda..."
            className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm leading-relaxed"
          />

          <input
            type="text"
            maxLength={500}
            value={actionStep}
            onChange={(e) => setActionStep(e.target.value)}
            placeholder="Langkah amal kecil hari ini (opsional)"
            className="w-full rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-sm"
          />

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] transition-colors"
            >
              {editingId ? 'Perbarui Catatan' : 'Simpan Jurnal'}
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
                Batal
              </button>
            )}
          </div>
        </form>

        {/* Journal Feed */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Arsip Jurnal ({filtered.length})
            </h2>
            <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E]">
              <button
                onClick={() => setFilterMood('all')}
                className={`px-2.5 py-1 text-xs rounded-md ${filterMood === 'all' ? 'bg-white dark:bg-[#0D1210] shadow-sm font-medium' : 'text-[#4F5E56]'}`}
              >
                Semua
              </button>
              {MOODS.map((m) => (
                <button
                  key={m.key}
                  onClick={() => setFilterMood(m.key)}
                  className={`px-2.5 py-1 text-xs rounded-md ${filterMood === m.key ? 'bg-white dark:bg-[#0D1210] shadow-sm font-medium' : 'text-[#4F5E56]'}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center text-sm text-[#5E6E66] dark:text-[#8FA097]">
              Belum ada catatan refleksi untuk filter ini.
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
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] capitalize">
                        QS. {j.surahName} : {j.ayahNumber} · {j.mood}{j.dateDisplay ? ` · ${j.dateDisplay}` : ''}
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                        {j.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(`${j.title}\nQS. ${j.surahName}:${j.ayahNumber}\n\n${j.reflection}`);
                          showToast('Refleksi disalin.');
                        }}
                        aria-label="Salin"
                        className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => startEdit(j)}
                        aria-label="Edit"
                        className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => deleteJournal(j.id)}
                        aria-label="Hapus"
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
                      Langkah amal: {j.actionStep}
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
