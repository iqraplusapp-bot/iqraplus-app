import React, { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, Volume2, X, XCircle } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { AppLanguage } from '../lib/i18n';
import { TAJWID_LEGEND, WAQF_SIGNS } from '../lib/tajwid';
import { playArabicWithFallback } from '../lib/qariAudio';

type RuleKey = (typeof TAJWID_LEGEND)[number]['key'];

interface RuleDetail {
  key: RuleKey;
  colorDot: string;
  badgeBg: string;
  title: Record<AppLanguage, string>;
  short: Record<AppLanguage, string>;
  detail: Record<AppLanguage, string>;
  letters: string;
  examples: { arabic: string; latin: string; surah: string }[];
}

const RULES: RuleDetail[] = [
  {
    key: 'ghunnah',
    colorDot: 'bg-amber-600 dark:bg-amber-400',
    badgeBg: 'bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300',
    title: { id: 'Ghunnah Musyaddadah', en: 'Ghunnah (Nasalization)', ar: 'الغنة المشددة' },
    short: { id: 'Dengung 2 harakat', en: 'Hold nasal sound 2 counts', ar: 'غنة بمقدار حركتين' },
    detail: {
      id: 'Setiap huruf Nun (نّ) atau Mim (مّ) yang bertasydid dibaca mendengung dari rongga hidung selama 2 harakat.',
      en: 'Whenever Nun (نّ) or Mim (مّ) carries a shaddah, hold a gentle nasal resonance for 2 counts.',
      ar: 'تُقرأ النون المشددة (نّ) والميم المشددة (مّ) بغنة ظاهرة من الخيشوم بمقدار حركتين.',
    },
    letters: 'نّ · مّ',
    examples: [
      { arabic: 'إِنَّا أَعْطَيْنَاكَ', latin: "Innā a'ṭaināka", surah: 'Al-Kautsar : 1' },
      { arabic: 'عَمَّ يَتَسَاءَلُونَ', latin: "'Amma yatasā'alūn", surah: "An-Naba' : 1" },
    ],
  },
  {
    key: 'idgham',
    colorDot: 'bg-teal-700 dark:bg-teal-400',
    badgeBg: 'bg-teal-50 text-teal-900 dark:bg-teal-950/50 dark:text-teal-300',
    title: { id: 'Idgham (Peleburan)', en: 'Idgham (Merging)', ar: 'الإدغام' },
    short: { id: 'Melebur nun sukun / tanwin', en: 'Merge nun sakinah or tanwin', ar: 'إدخال النون الساكنة أو التنوين' },
    detail: {
      id: 'Nun sukun atau tanwin bertemu huruf ي ر م ل و ن (yarmalūn). Bunyi nun dileburkan ke huruf berikutnya (dengan dengung untuk ي ن م و, tanpa dengung untuk ل ر).',
      en: 'When nun sakinah or tanwin meets ي ر م ل و ن, merge it into the following letter (nasalized for ي ن م و, clean without nasalization for ل ر).',
      ar: 'عند التقاء النون الساكنة أو التنوين بحروف (يرملون) تُدغم في الحرف التالي بغنة مع (ينمو) وبغير غنة مع (ل ر).',
    },
    letters: 'ي · ر · م · ل · و · ن',
    examples: [
      { arabic: 'مِنْ رَبِّهِمْ', latin: 'Mir-rabbihim', surah: 'Al-Baqarah : 5' },
      { arabic: 'فَمَنْ يَعْمَلْ', latin: "Famay-ya'mal", surah: 'Az-Zalzalah : 7' },
    ],
  },
  {
    key: 'qalqalah',
    colorDot: 'bg-blue-700 dark:bg-blue-400',
    badgeBg: 'bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-300',
    title: { id: 'Qalqalah (Pantulan)', en: 'Qalqalah (Echo / Bounce)', ar: 'القلقلة' },
    short: { id: 'Pantulan lembut huruf sukun', en: 'Subtle bounce on sukun', ar: 'اضطراب خفيف للحرف الساكن' },
    detail: {
      id: 'Huruf ق ط ب ج د (baju di toko) yang berharakat sukun atau waqaf dibaca memantul ringan tanpa menambah huruf vokal baru.',
      en: 'The five letters ق ط ب ج د produce a crisp, light rebound when carrying sukun or stopped on at the end of an ayah.',
      ar: 'حروف (قطب جد) الساكنة أو الموقوف عليها تُقرأ باهتزاز خفيف للمخرج دون تحريكها.',
    },
    letters: 'ق · ط · ب · ج · د',
    examples: [
      { arabic: 'قُلْ هُوَ اللّٰهُ أَحَدٌ', latin: 'Qul huwallāhu aḥad', surah: 'Al-Ikhlas : 1' },
      { arabic: 'لَمْ يَلِدْ وَلَمْ يُولَدْ', latin: 'Lam yalid wa lam yūlad', surah: 'Al-Ikhlas : 3' },
    ],
  },
  {
    key: 'mad',
    colorDot: 'bg-rose-700 dark:bg-rose-400',
    badgeBg: 'bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-300',
    title: { id: 'Mad Panjang', en: 'Madd (Elongation)', ar: 'المد' },
    short: { id: 'Panjangkan 2–6 harakat', en: 'Lengthen 2–6 counts', ar: 'إطالة الصوت ٢–٦ حركات' },
    detail: {
      id: 'Huruf bertanda alif kecil (ٰ) atau layar mad (آ / ٓ) dipanjangkan secara stabil sesuai jenis mad (2 harakat pada Mad Thabi‘i hingga 4–6 harakat pada Mad Wajib/Lazim).',
      en: 'Vowels marked with a dagger alif (ٰ) or maddah sign (آ / ٓ) are elongated steadily (2 counts natural, 4–6 counts connected/compulsory).',
      ar: 'تُمد حروف المد المعلّمة بالألف الخنجرية أو علامة المد بمقدار حركتين للطبيعي وحتى ٤–٦ حركات للواجب واللازم.',
    },
    letters: 'ا · و · ي · ٰ · ٓ',
    examples: [
      { arabic: 'وَلَا الضَّالِّينَ', latin: 'Wa laḍ-ḍāllīn', surah: 'Al-Fatihah : 7' },
      { arabic: 'الرَّحْمٰنِ الرَّحِيْمِ', latin: 'Ar-raḥmānir-raḥīm', surah: 'Al-Fatihah : 3' },
    ],
  },
  {
    key: 'ikhfa',
    colorDot: 'bg-violet-700 dark:bg-violet-400',
    badgeBg: 'bg-violet-50 text-violet-900 dark:bg-violet-950/50 dark:text-violet-300',
    title: { id: 'Ikhfa & Iqlab', en: 'Ikhfa & Iqlab', ar: 'الإخفاء والإقلاب' },
    short: { id: 'Samarkan bunyi dengan dengung', en: 'Conceal with light nasal tone', ar: 'إخفاء النون الساكنة مع الغنة' },
    detail: {
      id: 'Pada Ikhfa, bunyi nun sukun/tanwin disamarkan mendekati makhraj huruf berikutnya disertai dengung 2 harakat. Pada Iqlab (bertemu ب), nun berubah menjadi bunyi mim ringan.',
      en: 'In Ikhfa, nun sakinah/tanwin is partially concealed toward the next letter with 2 counts of nasal tone. In Iqlab (before ب), it turns into a soft mim sound.',
      ar: 'في الإخفاء يُستر صوت النون الساكنة أو التنوين مع غنة حركتين، وفي الإقلاب (قبل الباء) تُقلب ميماً مخفاة.',
    },
    letters: '15 huruf Ikhfa · ب (Iqlab)',
    examples: [
      { arabic: 'مِنْ شَرِّ', latin: 'Min syarri', surah: 'Al-Falaq : 2' },
      { arabic: 'مِنْ بَعْدِ', latin: "Mim ba'di", surah: 'Al-Baqarah : 27' },
    ],
  },
];

interface DrillItem {
  snippet: string;
  answer: RuleKey;
  hint: Record<AppLanguage, string>;
}

const DRILL_BANK: DrillItem[] = [
  {
    snippet: 'إِنَّا أَعْطَيْنَاكَ',
    answer: 'ghunnah',
    hint: { id: 'Perhatikan nun bertasydid (نّ).', en: 'Notice the nun with shaddah (نّ).', ar: 'لاحظ النون المشددة (نّ).' },
  },
  {
    snippet: 'قُلْ هُوَ اللّٰهُ أَحَدٌ',
    answer: 'qalqalah',
    hint: { id: 'Huruf د di akhir bacaan waqaf.', en: 'Letter د stopped at the end of the ayah.', ar: 'حرف الدال عند الوقف.' },
  },
  {
    snippet: 'مِنْ رَبِّهِمْ',
    answer: 'idgham',
    hint: { id: 'Nun sukun bertemu huruf ر.', en: 'Nun sakinah followed by ر.', ar: 'نون ساكنة بعدها راء.' },
  },
  {
    snippet: 'مِنْ شَرِّ مَا خَلَقَ',
    answer: 'ikhfa',
    hint: { id: 'Nun sukun bertemu huruf ش.', en: 'Nun sakinah followed by ش.', ar: 'نون ساكنة بعدها شين.' },
  },
  {
    snippet: 'وَلَا الضَّالِّينَ',
    answer: 'mad',
    hint: { id: 'Tanda panjang sebelum tasydid.', en: 'Elongation sign before shaddah.', ar: 'علامة مد قبل الحرف المشدد.' },
  },
];

const COPY: Record<
  AppLanguage,
  {
    title: string;
    subtitle: string;
    tabGuide: string;
    tabWaqf: string;
    tabDrill: string;
    lettersLabel: string;
    listen: string;
    drillPrompt: string;
    correct: string;
    wrong: string;
    next: string;
    finish: string;
    doneTitle: string;
    retry: string;
    close: string;
    note: string;
  }
> = {
  id: {
    title: 'Panduan Tajwid & Latihan Cepat',
    subtitle: 'Klik warna tajwid di mushaf untuk mempelajari kaidah dan mencoba kuis singkat.',
    tabGuide: 'Kaidah Warna',
    tabWaqf: 'Tanda Waqaf',
    tabDrill: 'Latihan 5 Soal',
    lettersLabel: 'Huruf kunci',
    listen: 'Dengar',
    drillPrompt: 'Kaidah tajwid manakah yang dominan pada potongan ini?',
    correct: 'Tepat! Barakallahu fiik.',
    wrong: 'Belum tepat. Jawaban yang benar:',
    next: 'Soal Berikutnya',
    finish: 'Lihat Hasil',
    doneTitle: 'Latihan Selesai',
    retry: 'Ulangi Latihan',
    close: 'Tutup',
    note: 'Panduan ini merupakan alat bantu belajar ringkas; untuk tashih bacaan, gunakan mesin Tahsin AI atau bimbingan guru.',
  },
  en: {
    title: 'Tajwid Rule Guide & Quick Drill',
    subtitle: 'Tap any color rule to understand how it sounds and practice with a short quiz.',
    tabGuide: 'Color Rules',
    tabWaqf: 'Waqf Marks',
    tabDrill: '5-Question Drill',
    lettersLabel: 'Key letters',
    listen: 'Listen',
    drillPrompt: 'Which Tajwid rule is highlighted in this phrase?',
    correct: 'Correct! Well done.',
    wrong: 'Not quite. Correct answer:',
    next: 'Next Question',
    finish: 'View Result',
    doneTitle: 'Drill Complete',
    retry: 'Practice Again',
    close: 'Close',
    note: 'This guide is a concise visual aid. For live feedback, use the Tahsin AI studio or a qualified teacher.',
  },
  ar: {
    title: 'دليل التجويد وتدريب سريع',
    subtitle: 'اختر أي لون تجويد لفهم القاعدة والاستماع للمثال والتدرب بسرعة.',
    tabGuide: 'القواعد الملونة',
    tabWaqf: 'علامات الوقف',
    tabDrill: 'تدريب ٥ أسئلة',
    lettersLabel: 'الحروف المفتاحية',
    listen: 'استمع',
    drillPrompt: 'ما حكم التجويد الظاهر في هذه العبارة؟',
    correct: 'أحسنت! إجابة صحيحة.',
    wrong: 'ليست دقيقة. الإجابة الصحيحة:',
    next: 'السؤال التالي',
    finish: 'عرض النتيجة',
    doneTitle: 'اكتمل التدريب',
    retry: 'إعادة التدريب',
    close: 'إغلاق',
    note: 'هذا الدليل وسيلة مساعدة مختصرة؛ لتصحيح التلاوة استخدم استوديو التحسين أو معلم مجاز.',
  },
};

export const TajwidGuideModal: React.FC<{
  open: boolean;
  initialRule?: RuleKey;
  onClose: () => void;
}> = ({ open, initialRule, onClose }) => {
  const { language } = useApp();
  const c = COPY[language];
  const [tab, setTab] = useState<'guide' | 'waqf' | 'drill'>('guide');
  const [selectedRule, setSelectedRule] = useState<RuleKey>(initialRule ?? 'ghunnah');

  // Drill state
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<RuleKey | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  const activeRule = useMemo(
    () => RULES.find((r) => r.key === (initialRule && open ? selectedRule : selectedRule)) ?? RULES[0],
    [initialRule, open, selectedRule]
  );

  React.useEffect(() => {
    if (open && initialRule) {
      setSelectedRule(initialRule);
      setTab('guide');
    }
  }, [open, initialRule]);

  if (!open) return null;

  const q = DRILL_BANK[idx];
  const answerRule = RULES.find((r) => r.key === q.answer)!;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E3E9E4] dark:border-[#212C27] flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.title}</h2>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] mt-0.5">{c.subtitle}</p>
          </div>
          <button
            onClick={onClose}
            aria-label={c.close}
            className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="px-5 pt-3 flex items-center gap-2">
          <div className="inline-flex p-0.5 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E] text-xs font-semibold">
            <button
              onClick={() => setTab('guide')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                tab === 'guide'
                  ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                  : 'text-[#5E6E66] dark:text-[#8FA097]'
              }`}
            >
              {c.tabGuide}
            </button>
            <button
              onClick={() => setTab('waqf')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                tab === 'waqf'
                  ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                  : 'text-[#5E6E66] dark:text-[#8FA097]'
              }`}
            >
              {c.tabWaqf}
            </button>
            <button
              onClick={() => setTab('drill')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                tab === 'drill'
                  ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                  : 'text-[#5E6E66] dark:text-[#8FA097]'
              }`}
            >
              {c.tabDrill}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {tab === 'guide' ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {RULES.map((r) => (
                  <button
                    key={r.key}
                    onClick={() => setSelectedRule(r.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      selectedRule === r.key
                        ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                        : 'border-[#DCE3DD] dark:border-[#24302A] text-[#4F5E56] dark:text-[#9FB0A7]'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${r.colorDot}`} />
                    <span>{r.title[language]}</span>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1512] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold ${activeRule.badgeBg}`}>
                      <span className={`w-2 h-2 rounded-full ${activeRule.colorDot}`} />
                      {activeRule.short[language]}
                    </span>
                    <h3 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE] mt-2">
                      {activeRule.title[language]}
                    </h3>
                  </div>
                  <div className="text-end">
                    <p className="text-[10px] uppercase tracking-wider text-[#5E6E66] dark:text-[#8FA097]">
                      {c.lettersLabel}
                    </p>
                    <p dir="rtl" className="font-arabic text-xl text-[#0F5132] dark:text-[#7BC49A]">
                      {activeRule.letters}
                    </p>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#3F4D46] dark:text-[#B8C7BF] leading-relaxed">
                  {activeRule.detail[language]}
                </p>

                <div className="grid sm:grid-cols-2 gap-3">
                  {activeRule.examples.map((ex) => (
                    <div
                      key={ex.arabic}
                      className="rounded-2xl border border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono text-[#5E6E66] dark:text-[#8FA097]">{ex.surah}</span>
                        <button
                          type="button"
                          onClick={() => playArabicWithFallback({ text: ex.arabic, slow: true })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-[10px] font-semibold"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>{c.listen}</span>
                        </button>
                      </div>
                      <p dir="rtl" className={`font-arabic text-2xl text-end tajwid-${activeRule.key}`}>
                        {ex.arabic}
                      </p>
                      <p className="text-xs italic text-[#5E6E66] dark:text-[#9FB0A7]">{ex.latin}</p>
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.note}</p>
            </>
          ) : tab === 'waqf' ? (
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-2.5">
                {WAQF_SIGNS.map((w) => (
                  <div
                    key={w.key}
                    className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1512] p-4 flex items-start gap-3"
                  >
                    <span
                      className={`inline-flex items-center justify-center min-w-[2.5rem] h-10 px-2 rounded-xl font-arabic text-xl font-bold shrink-0 ${w.cssClass}`}
                      style={{ marginInline: 0, verticalAlign: 'middle', fontSize: '1.15rem' }}
                    >
                      {w.symbol}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                        {w.name[language]}
                      </p>
                      <p className="text-xs text-[#4F5E56] dark:text-[#B0BFB7] leading-relaxed">
                        {w.meaning[language]}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.note}</p>
            </div>
          ) : !done ? (
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1512] p-5 space-y-4">
              <div className="flex items-center justify-between text-xs text-[#5E6E66] dark:text-[#8FA097]">
                <span>{idx + 1} / {DRILL_BANK.length}</span>
                <span className="font-mono tabular-nums font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                  {score}/{DRILL_BANK.length}
                </span>
              </div>
              <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.drillPrompt}</p>
              <div className="rounded-2xl bg-white dark:bg-[#131A17] border border-[#E3E9E4] dark:border-[#212C27] p-5 text-center space-y-2">
                <p dir="rtl" className="font-arabic text-3xl sm:text-4xl text-[#17211C] dark:text-[#EEF2EE]">
                  {q.snippet}
                </p>
                <button
                  type="button"
                  onClick={() => playArabicWithFallback({ text: q.snippet, slow: true })}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{c.listen}</span>
                </button>
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{q.hint[language]}</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                {RULES.map((r) => {
                  const isCorrect = r.key === q.answer;
                  const isPicked = picked === r.key;
                  return (
                    <button
                      key={r.key}
                      disabled={picked !== null}
                      onClick={() => {
                        setPicked(r.key);
                        if (isCorrect) setScore((s) => s + 1);
                      }}
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 text-start transition-colors ${
                        picked !== null
                          ? isCorrect
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                            : isPicked
                              ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700'
                              : 'border-[#DCE3DD] dark:border-[#24302A] opacity-50'
                          : 'border-[#DCE3DD] dark:border-[#24302A] hover:border-[#0F5132]'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${r.colorDot}`} />
                      <span>{r.title[language]}</span>
                    </button>
                  );
                })}
              </div>

              {picked !== null && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      picked === q.answer ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {picked === q.answer ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                    <span>
                      {picked === q.answer ? c.correct : `${c.wrong} ${answerRule.title[language]}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (idx + 1 < DRILL_BANK.length) {
                        setIdx((i) => i + 1);
                        setPicked(null);
                      } else {
                        setDone(true);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold"
                  >
                    {idx + 1 < DRILL_BANK.length ? c.next : c.finish}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1512] p-8 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 mx-auto text-[#0F5132] dark:text-[#7BC49A]" />
              <h3 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.doneTitle}</h3>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                {score} / {DRILL_BANK.length}
              </p>
              <button
                type="button"
                onClick={() => {
                  setIdx(0);
                  setPicked(null);
                  setScore(0);
                  setDone(false);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{c.retry}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
