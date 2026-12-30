/**
 * Fast structured Arabic morphology, root, lemma, Gharib al-Qur'an lexicon, and topic fetcher.
 * Powered by Quranpedia v2 public API (no API key, CORS-enabled, ~300ms) with IndexedDB caching.
 * All returned strings are sanitized as plain text (never injected as HTML).
 */
import { idbGet, idbSet } from './offlineDb';
import type { AppLanguage } from './i18n';

export interface MorphologySegment {
  text: string;
  role: 'prefix' | 'stem' | 'suffix' | string;
  partOfSpeech: string;
  partOfSpeechAr: string;
  descriptionAr: string;
  features: Record<string, string>;
}

export interface WordMorphology {
  position: number;
  text: string;
  translationEn: string;
  transliteration: string;
  root: string | null;
  lemma: string | null;
  segments: MorphologySegment[];
}

export interface GharibBookMeaning {
  bookId: number;
  bookName: string;
  author: string;
  entries: { word: string; meaning: string }[];
}

export interface TopicAyahLink {
  label: string;
  surah: number;
  ayah: number;
}

export interface AyahTopicRef {
  id: number;
  nameAr: string;
  parentNameAr?: string;
  ayahs: string;
  ayahLinks: TopicAyahLink[];
}

export interface RootMorphForm {
  lemma: string;
  sampleWord: string;
  pos: string;
  derivedTag?: string;
  count: number;
  ayahCount: number;
  sampleAyahs: string[];
}

export interface QuranRootStats {
  root: string;
  normalizedRoot: string;
  totalOccurrences: number;
  ayahCount: number;
  formsCount: number;
  forms: RootMorphForm[];
  sampleAyahs: string[];
  source: 'cache' | 'online';
}

export interface AyahMorphologyBundle {
  words: Record<number, WordMorphology>;
  gharibBooks: GharibBookMeaning[];
  topics: AyahTopicRef[];
  source: 'cache' | 'online' | 'unavailable';
}

const CACHE_PREFIX = 'iqraplus_morph_v2_';
const ROOT_CACHE_PREFIX = 'iqraplus_root_v1_';

function cleanText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const POS_LABELS: Record<string, { id: string; en: string; ar: string }> = {
  noun: { id: 'Nomina (Isim)', en: 'Noun', ar: 'اسم' },
  proper_noun: { id: 'Nama Diri (Alam)', en: 'Proper Noun', ar: 'علم' },
  verb: { id: 'Verba (Fi’il)', en: 'Verb', ar: 'فعل' },
  adjective: { id: 'Adjektiva (Shifat)', en: 'Adjective', ar: 'صفة' },
  preposition: { id: 'Preposisi (Harf Jar)', en: 'Preposition', ar: 'حرف جر' },
  pronoun: { id: 'Pronomina (Dhamir)', en: 'Pronoun', ar: 'ضمير' },
  personal_pronoun: { id: 'Dhamir', en: 'Personal Pronoun', ar: 'ضمير' },
  relative_pronoun: { id: 'Isim Maushul', en: 'Relative Pronoun', ar: 'اسم موصول' },
  demonstrative_pronoun: { id: 'Isim Isyarah', en: 'Demonstrative', ar: 'اسم إشارة' },
  determiner: { id: 'Alif-Lam (Ta’rif)', en: 'Determiner (al-)', ar: 'أل التعريف' },
  conjunction: { id: 'Konjungsi (Athaf)', en: 'Conjunction', ar: 'حرف عطف' },
  negative_particle: { id: 'Partikel Nafi', en: 'Negative Particle', ar: 'حرف نفي' },
  conditional: { id: 'Partikel Syarat', en: 'Conditional', ar: 'أداة شرط' },
  interrogative: { id: 'Istifham (Tanya)', en: 'Interrogative', ar: 'أداة استفهام' },
  adverb: { id: 'Zharaf (Keterangan)', en: 'Adverb', ar: 'ظرف' },
  time_adverb: { id: 'Zharaf Zaman', en: 'Time Adverb', ar: 'ظرف زمان' },
  location_adverb: { id: 'Zharaf Makan', en: 'Location Adverb', ar: 'ظرف مكان' },
  accusative_particle: { id: 'Harf Nashab', en: 'Accusative Particle', ar: 'حرف نصب' },
  emphatic_particle: { id: 'Lam Taukid', en: 'Emphatic Particle', ar: 'لام التوكيد' },
  subordinating_conjunction: { id: 'Harf Mashdari', en: 'Subordinating Conj.', ar: 'حرف مصدري' },
  particle: { id: 'Partikel (Harf)', en: 'Particle', ar: 'حرف' },
};

const ROLE_LABELS: Record<string, { id: string; en: string; ar: string }> = {
  prefix: { id: 'Awalan', en: 'Prefix', ar: 'سابقة' },
  stem: { id: 'Kata Inti', en: 'Stem', ar: 'جذع' },
  suffix: { id: 'Akhiran', en: 'Suffix', ar: 'لاحقة' },
};

const FEATURE_LABELS: Record<string, { id: string; en: string; ar: string }> = {
  nominative: { id: 'Marfu’ (Rafa’)', en: 'Nominative', ar: 'مرفوع' },
  accusative: { id: 'Manshub (Nashab)', en: 'Accusative', ar: 'منصوب' },
  genitive: { id: 'Majrur (Jar)', en: 'Genitive', ar: 'مجرور' },
  masculine: { id: 'Muzakkar', en: 'Masculine', ar: 'مذكر' },
  feminine: { id: 'Muannats', en: 'Feminine', ar: 'مؤنث' },
  singular: { id: 'Mufrad', en: 'Singular', ar: 'مفرد' },
  dual: { id: 'Mutsanna', en: 'Dual', ar: 'مثنى' },
  plural: { id: 'Jamak', en: 'Plural', ar: 'جمع' },
  perfect: { id: 'Madhi (Lampau)', en: 'Perfect', ar: 'ماضٍ' },
  imperfect: { id: 'Mudhari’ (Kini/Akan)', en: 'Imperfect', ar: 'مضارع' },
  imperative: { id: 'Amr (Perintah)', en: 'Imperative', ar: 'أمر' },
  active: { id: 'Ma’lum (Aktif)', en: 'Active', ar: 'مبني للمعلوم' },
  passive: { id: 'Majhul (Pasif)', en: 'Passive', ar: 'مبني للمجهول' },
  definite: { id: 'Ma’rifah', en: 'Definite', ar: 'معرفة' },
  indefinite: { id: 'Nakirah', en: 'Indefinite', ar: 'نكرة' },
};

export function formatPosLabel(pos: string, posAr: string, lang: AppLanguage): string {
  const key = pos.toLowerCase();
  if (lang === 'ar') return posAr || POS_LABELS[key]?.ar || pos;
  return POS_LABELS[key]?.[lang] || pos.replace(/_/g, ' ') || posAr;
}

export function formatRoleLabel(role: string, lang: AppLanguage): string {
  const key = role.toLowerCase();
  return ROLE_LABELS[key]?.[lang] || role;
}

export function formatFeatureValues(features: Record<string, string>, lang: AppLanguage): string[] {
  const out: string[] = [];
  for (const rawVal of Object.values(features)) {
    const val = String(rawVal || '').toLowerCase();
    if (!val) continue;
    out.push(FEATURE_LABELS[val]?.[lang] || rawVal.replace(/_/g, ' '));
  }
  return out;
}

export function formatArabicRootSpaced(root: string | null): string {
  if (!root) return '';
  const cleaned = root.trim();
  if (!cleaned) return '';
  return cleaned.split('').join(' · ');
}

export function parseAyahRefToken(raw: string): TopicAyahLink | null {
  const token = raw.trim();
  if (!token) return null;
  // Matches "1:1" or "19:44-45" or "19:44–45"
  const match = token.match(/^(\d{1,3}):(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/);
  if (!match) return null;
  const surah = Number(match[1]);
  const ayah = Number(match[2]);
  const endAyah = match[3] ? Number(match[3]) : null;
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return null;
  if (!Number.isInteger(ayah) || ayah < 1 || ayah > 286) return null;
  const label =
    endAyah && Number.isInteger(endAyah) && endAyah > ayah
      ? `${surah}:${ayah}–${endAyah}`
      : `${surah}:${ayah}`;
  return { label, surah, ayah };
}

export function parseAyahRefList(raw: string, limit = 12): TopicAyahLink[] {
  if (!raw) return [];
  const out: TopicAyahLink[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const link = parseAyahRefToken(part);
    if (!link) continue;
    const key = `${link.surah}:${link.ayah}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(link);
    if (out.length >= limit) break;
  }
  return out;
}

const CORPUS_POS_LABELS: Record<string, { id: string; en: string; ar: string }> = {
  N: { id: 'Isim', en: 'Noun', ar: 'اسم' },
  V: { id: 'Fi’il', en: 'Verb', ar: 'فعل' },
  P: { id: 'Harf', en: 'Particle', ar: 'حرف' },
  ADJ: { id: 'Shifat', en: 'Adj.', ar: 'صفة' },
  ACT_PCPL: { id: 'Isim Fa’il', en: 'Active Participle', ar: 'اسم فاعل' },
  PASS_PCPL: { id: 'Isim Maf’ul', en: 'Passive Participle', ar: 'اسم مفعول' },
  VN: { id: 'Mashdar', en: 'Verbal Noun', ar: 'مصدر' },
};

export function formatMorphFormTag(
  pos: string,
  derivedTag: string | undefined,
  lang: AppLanguage
): string {
  if (derivedTag) {
    if (derivedTag.startsWith('VF:')) {
      const formNum = derivedTag.slice(3);
      return lang === 'ar'
        ? `فعل (وزن ${formNum})`
        : lang === 'en'
          ? `Verb (Form ${formNum})`
          : `Fi’il (Wazan ${formNum})`;
    }
    const label = CORPUS_POS_LABELS[derivedTag]?.[lang];
    if (label) return label;
  }
  return CORPUS_POS_LABELS[pos]?.[lang] || pos;
}

export async function fetchRootStats(rawRoot: string): Promise<QuranRootStats | null> {
  const trimmed = rawRoot.trim();
  if (!trimmed) return null;
  const cacheKey = `${ROOT_CACHE_PREFIX}${trimmed}`;

  const cached = await idbGet<QuranRootStats>(cacheKey);
  if (cached && typeof cached.totalOccurrences === 'number' && Array.isArray(cached.forms)) {
    return { ...cached, source: 'cache' };
  }

  try {
    const res = await fetch(`/api/quran/root-stats?root=${encodeURIComponent(trimmed)}`, {
      signal: AbortSignal.timeout(22_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Omit<QuranRootStats, 'source'>;
    if (!data || typeof data.totalOccurrences !== 'number') return null;
    const result: QuranRootStats = { ...data, source: 'online' };
    await idbSet(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

export async function fetchAyahMorphology(
  surahNumber: number,
  ayahNumber: number
): Promise<AyahMorphologyBundle> {
  const safeS = Math.min(114, Math.max(1, Math.round(surahNumber)));
  const safeA = Math.max(1, Math.round(ayahNumber));
  const cacheKey = `${CACHE_PREFIX}${safeS}_${safeA}`;

  const cached = await idbGet<AyahMorphologyBundle>(cacheKey);
  if (cached && cached.words && Object.keys(cached.words).length > 0) {
    return { ...cached, source: 'cache' };
  }

  const key = `${safeS}:${safeA}`;
  const baseUrl = `https://api.quranpedia.net/v2/ayahs/${key}`;

  try {
    const [wordsRes, meaningsRes, topicsRes] = await Promise.all([
      fetch(`${baseUrl}/words`, { signal: AbortSignal.timeout(7000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`${baseUrl}/word-meanings`, { signal: AbortSignal.timeout(7000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`${baseUrl}/topics`, { signal: AbortSignal.timeout(7000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);

    const wordsMap: Record<number, WordMorphology> = {};
    const rawWords = Array.isArray(wordsRes?.data) ? wordsRes.data : [];
    for (const w of rawWords) {
      const pos = Number(w?.position);
      if (!Number.isInteger(pos) || pos < 1) continue;
      const segs: MorphologySegment[] = Array.isArray(w?.segments)
        ? w.segments.map((s: Record<string, unknown>) => ({
            text: cleanText(s?.text),
            role: cleanText(s?.role) || 'stem',
            partOfSpeech: cleanText(s?.part_of_speech),
            partOfSpeechAr: cleanText(s?.part_of_speech_ar),
            descriptionAr: cleanText(s?.description_ar),
            features:
              s?.features && typeof s.features === 'object' && !Array.isArray(s.features)
                ? Object.fromEntries(
                    Object.entries(s.features as Record<string, unknown>)
                      .filter(([, v]) => typeof v === 'string' && v.trim())
                      .map(([k, v]) => [k, cleanText(v)])
                  )
                : {},
          }))
        : [];

      wordsMap[pos] = {
        position: pos,
        text: cleanText(w?.text),
        translationEn: cleanText(w?.translation_en),
        transliteration: cleanText(w?.transliteration),
        root: typeof w?.root === 'string' && w.root.trim() ? cleanText(w.root) : null,
        lemma: typeof w?.lemma === 'string' && w.lemma.trim() ? cleanText(w.lemma) : null,
        segments: segs,
      };
    }

    const gharibBooks: GharibBookMeaning[] = [];
    const rawBooks = Array.isArray(meaningsRes?.data) ? meaningsRes.data : [];
    for (const b of rawBooks) {
      const entries = Array.isArray(b?.words)
        ? b.words
            .map((e: Record<string, unknown>) => ({
              word: cleanText(e?.text),
              meaning: cleanText(e?.meaning),
            }))
            .filter((e: { word: string; meaning: string }) => e.word && e.meaning)
        : [];
      if (entries.length === 0) continue;
      gharibBooks.push({
        bookId: Number(b?.book?.id) || 0,
        bookName: cleanText(b?.book?.name_ar || b?.book?.name_en || 'Gharib al-Qur’an'),
        author: cleanText(b?.book?.author_ar || ''),
        entries,
      });
    }

    const topics: AyahTopicRef[] = [];
    const rawTopics = Array.isArray(topicsRes?.data) ? topicsRes.data : [];
    for (const t of rawTopics.slice(0, 6)) {
      const nameAr = cleanText(t?.name_ar);
      if (!nameAr) continue;
      const rawAyahs = cleanText(t?.ayahs);
      const ayahLinks = parseAyahRefList(rawAyahs, 10);
      topics.push({
        id: Number(t?.id) || 0,
        nameAr,
        parentNameAr: cleanText(t?.parent?.name_ar) || undefined,
        ayahs: ayahLinks.map((l) => l.label).join(', '),
        ayahLinks,
      });
    }

    const bundle: AyahMorphologyBundle = {
      words: wordsMap,
      gharibBooks,
      topics,
      source: Object.keys(wordsMap).length > 0 ? 'online' : 'unavailable',
    };

    if (bundle.source === 'online') {
      await idbSet(cacheKey, bundle);
    }
    return bundle;
  } catch {
    return { words: {}, gharibBooks: [], topics: [], source: 'unavailable' };
  }
}
