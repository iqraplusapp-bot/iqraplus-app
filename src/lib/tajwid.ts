export interface TajwidSegment {
  text: string;
  rule: 'normal' | 'ghunnah' | 'qalqalah' | 'mad' | 'idgham' | 'ikhfa';
}

export const TAJWID_LEGEND = [
  { key: 'ghunnah', label: 'Ghunnah / Musyaddad', colorClass: 'bg-amber-600 dark:bg-amber-400', textClass: 'tajwid-ghunnah', desc: 'Dengung 2 harakat (نّ / مّ)' },
  { key: 'idgham', label: 'Idgham / Tasydid', colorClass: 'bg-teal-700 dark:bg-teal-400', textClass: 'tajwid-idgham', desc: 'Peleburan bunyi huruf' },
  { key: 'qalqalah', label: 'Qalqalah', colorClass: 'bg-blue-700 dark:bg-blue-400', textClass: 'tajwid-qalqalah', desc: 'Pantulan (ق ط ب ج د) sukun' },
  { key: 'mad', label: 'Mad Panjang', colorClass: 'bg-rose-700 dark:bg-rose-400', textClass: 'tajwid-mad', desc: 'Bacaan panjang 2–6 harakat' },
  { key: 'ikhfa', label: 'Ikhfa / Iqlab', colorClass: 'bg-violet-700 dark:bg-violet-400', textClass: 'tajwid-ikhfa', desc: 'Samarkan bunyi nun sukun / tanwin' },
] as const;

const QALQALAH_LETTERS = new Set(['ق', 'ط', 'ب', 'ج', 'د']);
const IKHFA_LETTERS = new Set(['ت', 'ث', 'ج', 'د', 'ذ', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ف', 'ق', 'ك']);
const IDGHAM_LETTERS = new Set(['ي', 'ر', 'م', 'ل', 'و', 'ن']);
const SHADDA = '\u0651';
const SUKUN = '\u0652';
const MADDA = '\u0653';
const DAGGER_ALIF = '\u0670';
const FATHATAN = '\u064B';
const DAMMATAN = '\u064C';
const KASRATAN = '\u064D';

/**
 * Lightweight heuristic tajwid highlighter per Arabic word for visual recitation guidance.
 * Not a substitute for a certified mushaf tajwid, designed as a study aid.
 */
export function highlightTajwidWords(arabicText: string): TajwidSegment[] {
  const words = arabicText.split(/\s+/).filter(Boolean);
  const result: TajwidSegment[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const nextW = words[i + 1] ?? '';
    let rule: TajwidSegment['rule'] = 'normal';

    if (w.includes(`ن${SHADDA}`) || w.includes(`م${SHADDA}`)) {
      rule = 'ghunnah';
    } else if (w.includes(MADDA) || w.includes(DAGGER_ALIF) || w.includes('آ')) {
      rule = 'mad';
    } else if (
      (w.includes(FATHATAN) || w.includes(DAMMATAN) || w.includes(KASRATAN) || w.includes(`ن${SUKUN}`)) &&
      nextW
    ) {
      const firstChar = nextW[0];
      if (IDGHAM_LETTERS.has(firstChar)) {
        rule = 'idgham';
      } else if (IKHFA_LETTERS.has(firstChar) || firstChar === 'ب') {
        rule = 'ikhfa';
      }
    } else {
      // Check qalqalah letter with sukun
      for (let j = 0; j < w.length - 1; j++) {
        if (QALQALAH_LETTERS.has(w[j]) && w[j + 1] === SUKUN) {
          rule = 'qalqalah';
          break;
        }
      }
    }

    result.push({ text: w, rule });
  }

  return result;
}
