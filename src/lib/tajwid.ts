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

const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/** Convert Latin digits to Eastern Arabic-Indic numerals (e.g. 12 -> ١٢). */
export function toArabicDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => ARABIC_INDIC_DIGITS[Number(d)] ?? d);
}

/** Format an ayah number with traditional ornate Arabic brackets (e.g. 1 -> ﴿١﴾). */
export function formatAyahMarker(ayahNumber: number | string): string {
  return `﴿${toArabicDigits(ayahNumber)}﴾`;
}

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

export type WaqfKey = 'lazim' | 'laa' | 'jaiz' | 'wasl' | 'waqf' | 'muanaqah' | 'saktah';

export interface WaqfInfo {
  key: WaqfKey;
  char: string;
  symbol: string;
  cssClass: string;
  dotClass: string;
  name: Record<'id' | 'en' | 'ar', string>;
  meaning: Record<'id' | 'en' | 'ar', string>;
}

/**
 * Standard Quranic Unicode Waqf marks (U+06D6 .. U+06DC) used by both
 * equran.id (Mushaf Standar Indonesia) and api.alquran.cloud (Madinah Mushaf Uthmani).
 */
export const WAQF_SIGNS: WaqfInfo[] = [
  {
    key: 'lazim',
    char: '\u06D8', // ۘ
    symbol: 'مـ',
    cssClass: 'waqf-lazim',
    dotClass: 'bg-rose-700 dark:bg-rose-400',
    name: { id: 'Waqaf Lazim', en: 'Mandatory Stop', ar: 'الوقف اللازم' },
    meaning: {
      id: 'Harus berhenti agar makna ayat tetap utuh.',
      en: 'Stop here to preserve the intended meaning.',
      ar: 'يلزم الوقف حتى لا يتغير المعنى.',
    },
  },
  {
    key: 'laa',
    char: '\u06D9', // ۙ
    symbol: 'لا',
    cssClass: 'waqf-laa',
    dotClass: 'bg-amber-700 dark:bg-amber-400',
    name: { id: 'Laa Waqf (Adamul Waqf)', en: 'Do Not Stop', ar: 'لا تقف' },
    meaning: {
      id: 'Dilarang berhenti; teruskan bacaan ke kata berikutnya.',
      en: 'Avoid stopping; continue directly to the next word.',
      ar: 'يُنهى عن الوقف هنا ويُوصل بما بعده.',
    },
  },
  {
    key: 'jaiz',
    char: '\u06DA', // ۚ
    symbol: 'ج',
    cssClass: 'waqf-jaiz',
    dotClass: 'bg-[#0F5132] dark:bg-emerald-400',
    name: { id: 'Waqaf Jaiz', en: 'Permissible Stop', ar: 'وقف جائز' },
    meaning: {
      id: 'Boleh berhenti dan boleh juga melanjutkan bacaan.',
      en: 'Equally permissible to stop or continue.',
      ar: 'يجوز الوقف والوصل بالتساوي.',
    },
  },
  {
    key: 'wasl',
    char: '\u06D6', // ۖ
    symbol: 'صلى',
    cssClass: 'waqf-wasl',
    dotClass: 'bg-teal-700 dark:bg-teal-400',
    name: { id: 'Al-Waslu Aula', en: 'Continue Preferred', ar: 'الوصل أولى' },
    meaning: {
      id: 'Boleh berhenti, tetapi melanjutkan bacaan lebih utama.',
      en: 'Permissible to stop, though continuing is preferred.',
      ar: 'يجوز الوقف، لكن الوصل أولى.',
    },
  },
  {
    key: 'waqf',
    char: '\u06D7', // ۗ
    symbol: 'قلى',
    cssClass: 'waqf-waqf',
    dotClass: 'bg-[#A67C35] dark:bg-[#DFC27D]',
    name: { id: 'Al-Waqfu Aula', en: 'Stop Preferred', ar: 'الوقف أولى' },
    meaning: {
      id: 'Boleh terus, tetapi berhenti lebih utama.',
      en: 'Permissible to continue, though stopping is preferred.',
      ar: 'يجوز الوصل، لكن الوقف أولى.',
    },
  },
  {
    key: 'muanaqah',
    char: '\u06DB', // ۛ
    symbol: '∴',
    cssClass: 'waqf-muanaqah',
    dotClass: 'bg-violet-700 dark:bg-violet-400',
    name: { id: "Waqaf Mu'anaqah", en: 'Embracing Stop', ar: 'وقف المعانقة' },
    meaning: {
      id: 'Berhenti di salah satu dari dua tanda titik tiga (jangan keduanya).',
      en: 'Stop at one of the paired signs, not both.',
      ar: 'قف على أحد الموضعين دون الآخر.',
    },
  },
  {
    key: 'saktah',
    char: '\u06DC', // ۜ
    symbol: 'س',
    cssClass: 'waqf-saktah',
    dotClass: 'bg-blue-700 dark:bg-blue-400',
    name: { id: 'Saktah', en: 'Brief Pause', ar: 'السكتة' },
    meaning: {
      id: 'Berhenti sejenak (±2 harakat) tanpa mengambil napas lalu lanjut.',
      en: 'Pause briefly without taking a breath, then continue.',
      ar: 'سكتة لطيفة دون تنفس ثم متابعة القراءة.',
    },
  },
];

export const WAQF_BY_CHAR: Record<string, WaqfInfo> = Object.fromEntries(
  WAQF_SIGNS.map((w) => [w.char, w])
);

export const WAQF_MARK_RE = /[\u06D6-\u06DC]/g;
const STANDALONE_WAQF_RE = /^[\u06D6-\u06DC\s]+$/;

/** Returns true if a whitespace-split token consists solely of waqf sign(s). */
export function isStandaloneWaqfToken(token: string): boolean {
  return Boolean(token) && STANDALONE_WAQF_RE.test(token);
}

/** Splits a Quranic token into its core Arabic text and any embedded/trailing waqf mark info(s). */
export function splitWordAndWaqf(token: string): { base: string; waqfs: WaqfInfo[] } {
  const waqfs: WaqfInfo[] = [];
  const base = token.replace(WAQF_MARK_RE, (ch) => {
    const info = WAQF_BY_CHAR[ch];
    if (info) waqfs.push(info);
    return '';
  });
  return { base: base.trim(), waqfs };
}

/**
 * Splits a full ayah text into ordered word segments paired with their attached/following waqf marks
 * so readers and highlights never treat standalone waqf glyphs as pronounceable words.
 */
export function parseAyahWithWaqf(
  arabicText: string
): Array<{ kind: 'word'; text: string; waqfs: WaqfInfo[] } | { kind: 'waqf'; waqfs: WaqfInfo[] }> {
  const rawTokens = arabicText.split(/\s+/).filter(Boolean);
  const out: Array<
    { kind: 'word'; text: string; waqfs: WaqfInfo[] } | { kind: 'waqf'; waqfs: WaqfInfo[] }
  > = [];

  for (const tok of rawTokens) {
    if (isStandaloneWaqfToken(tok)) {
      const { waqfs } = splitWordAndWaqf(tok);
      if (waqfs.length > 0) {
        out.push({ kind: 'waqf', waqfs });
      }
      continue;
    }
    const { base, waqfs } = splitWordAndWaqf(tok);
    if (base) {
      out.push({ kind: 'word', text: base, waqfs });
    } else if (waqfs.length > 0) {
      out.push({ kind: 'waqf', waqfs });
    }
  }
  return out;
}

