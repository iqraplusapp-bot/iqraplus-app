/**
 * Multi-translation and multi-tafsir fetcher inspired by Al Quran (Tafsir & by Word).
 * Uses public Quran.com v4 & Al-Qur'an Cloud APIs with IndexedDB offline caching.
 * All external HTML is safely stripped to structured plain text (never injected as HTML).
 */
import { idbGet, idbSet } from './offlineDb';
import { fetchSurahTafsir } from './quranApi';
import type { AppLanguage } from './i18n';

export type TafsirEditionId =
  | 'kemenag_id'
  | 'jalalayn_id'
  | 'ibn_kathir_en'
  | 'maarif_en'
  | 'tazkirul_en'
  | 'muyassar_ar'
  | 'sadi_ar'
  | 'ibn_kathir_ar'
  | 'qurtubi_ar'
  | 'tabari_ar';

export interface TafsirEditionOption {
  id: TafsirEditionId;
  label: string;
  author: string;
  lang: 'id' | 'en' | 'ar';
  rtl?: boolean;
  source: 'kemenag' | 'alquran_cloud' | 'quran_com';
  remoteId?: number | string;
}

export const TAFSIR_EDITIONS: TafsirEditionOption[] = [
  {
    id: 'kemenag_id',
    label: 'Kemenag RI (Ringkas)',
    author: 'Kementerian Agama RI',
    lang: 'id',
    source: 'kemenag',
  },
  {
    id: 'jalalayn_id',
    label: 'Tafsir Jalalayn (ID)',
    author: 'As-Suyuthi & Al-Mahalli',
    lang: 'id',
    source: 'alquran_cloud',
    remoteId: 'id.jalalayn',
  },
  {
    id: 'ibn_kathir_en',
    label: 'Ibn Kathir (Abridged)',
    author: 'Hafiz Ibn Kathir',
    lang: 'en',
    source: 'quran_com',
    remoteId: 169,
  },
  {
    id: 'maarif_en',
    label: "Ma'arif al-Qur'an",
    author: 'Mufti Muhammad Shafi',
    lang: 'en',
    source: 'quran_com',
    remoteId: 168,
  },
  {
    id: 'tazkirul_en',
    label: 'Tazkirul Quran',
    author: 'Maulana Wahiduddin Khan',
    lang: 'en',
    source: 'quran_com',
    remoteId: 817,
  },
  {
    id: 'muyassar_ar',
    label: 'التفسير الميسر',
    author: 'مجمع الملك فهد',
    lang: 'ar',
    rtl: true,
    source: 'quran_com',
    remoteId: 16,
  },
  {
    id: 'sadi_ar',
    label: 'تفسير السعدي',
    author: 'عبد الرحمن السعدي',
    lang: 'ar',
    rtl: true,
    source: 'quran_com',
    remoteId: 91,
  },
  {
    id: 'ibn_kathir_ar',
    label: 'تفسير ابن كثير',
    author: 'الحافظ ابن كثير',
    lang: 'ar',
    rtl: true,
    source: 'quran_com',
    remoteId: 14,
  },
  {
    id: 'qurtubi_ar',
    label: 'تفسير القرطبي',
    author: 'الإمام القرطبي',
    lang: 'ar',
    rtl: true,
    source: 'quran_com',
    remoteId: 90,
  },
  {
    id: 'tabari_ar',
    label: 'تفسير الطبري',
    author: 'الإمام الطبري',
    lang: 'ar',
    rtl: true,
    source: 'quran_com',
    remoteId: 15,
  },
];

export type TranslationEditionId =
  | 'default'
  | 'id.indonesian'
  | 'en.sahih'
  | 'en.yusufali'
  | 'ar.muyassar';

export interface TranslationEditionOption {
  id: TranslationEditionId;
  label: string;
  lang: 'id' | 'en' | 'ar';
  rtl?: boolean;
}

export const TRANSLATION_EDITIONS: TranslationEditionOption[] = [
  { id: 'id.indonesian', label: 'Kemenag RI (ID)', lang: 'id' },
  { id: 'en.sahih', label: 'Saheeh International (EN)', lang: 'en' },
  { id: 'en.yusufali', label: 'Yusuf Ali (EN)', lang: 'en' },
  { id: 'ar.muyassar', label: 'الميسر (AR)', lang: 'ar', rtl: true },
];

export function defaultTafsirForLanguage(lang: AppLanguage): TafsirEditionId {
  if (lang === 'en') return 'ibn_kathir_en';
  if (lang === 'ar') return 'muyassar_ar';
  return 'kemenag_id';
}

export function defaultTranslationForLanguage(lang: AppLanguage): TranslationEditionId {
  if (lang === 'en') return 'en.sahih';
  if (lang === 'ar') return 'ar.muyassar';
  return 'id.indonesian';
}

/** Safely converts API HTML tafsir text into clean, readable plain text paragraphs. */
export function htmlToPlainParagraphs(raw: string): string[] {
  if (!raw) return [];
  const withBreaks = raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|blockquote)>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
  return withBreaks
    .split(/\n{2,}/)
    .map((block) => block.replace(/[ \t]+/g, ' ').replace(/\n /g, '\n').trim())
    .filter(Boolean);
}

const TAFSIR_CACHE_PREFIX = 'iqraplus_tafsir_ed_v1_';
const TRANS_CACHE_PREFIX = 'iqraplus_trans_ed_v1_';

export async function fetchAyahTafsirEdition(
  editionId: TafsirEditionId,
  surahNumber: number,
  ayahNumber: number
): Promise<{ paragraphs: string[]; source: 'cache' | 'online' | 'unavailable'; author: string; rtl: boolean }> {
  const ed = TAFSIR_EDITIONS.find((e) => e.id === editionId) ?? TAFSIR_EDITIONS[0];
  const safeS = Math.min(114, Math.max(1, Math.round(surahNumber)));
  const safeA = Math.max(1, Math.round(ayahNumber));

  if (ed.source === 'kemenag') {
    const map = await fetchSurahTafsir(safeS);
    const text = map[safeA];
    return {
      paragraphs: text ? htmlToPlainParagraphs(text) : [],
      source: text ? 'cache' : 'unavailable',
      author: ed.author,
      rtl: false,
    };
  }

  if (ed.source === 'alquran_cloud' && typeof ed.remoteId === 'string') {
    const surahCacheKey = `${TAFSIR_CACHE_PREFIX}${ed.id}_s${safeS}`;
    const cachedMap = await idbGet<Record<number, string>>(surahCacheKey);
    if (cachedMap && cachedMap[safeA]) {
      return {
        paragraphs: htmlToPlainParagraphs(cachedMap[safeA]),
        source: 'cache',
        author: ed.author,
        rtl: Boolean(ed.rtl),
      };
    }
    try {
      const res = await fetch(`https://api.alquran.cloud/v1/surah/${safeS}/${ed.remoteId}`);
      if (!res.ok) return { paragraphs: [], source: 'unavailable', author: ed.author, rtl: Boolean(ed.rtl) };
      const json = await res.json();
      const rawAyahs = json?.data?.ayahs;
      if (Array.isArray(rawAyahs)) {
        const nextMap: Record<number, string> = {};
        for (const a of rawAyahs) {
          const n = Number(a?.numberInSurah);
          if (Number.isInteger(n) && typeof a?.text === 'string') {
            nextMap[n] = a.text;
          }
        }
        if (Object.keys(nextMap).length > 0) {
          await idbSet(surahCacheKey, nextMap);
        }
        const hit = nextMap[safeA];
        return {
          paragraphs: hit ? htmlToPlainParagraphs(hit) : [],
          source: hit ? 'online' : 'unavailable',
          author: ed.author,
          rtl: Boolean(ed.rtl),
        };
      }
    } catch {
      return { paragraphs: [], source: 'unavailable', author: ed.author, rtl: Boolean(ed.rtl) };
    }
  }

  if (ed.source === 'quran_com' && typeof ed.remoteId === 'number') {
    const key = `${TAFSIR_CACHE_PREFIX}${ed.id}_${safeS}_${safeA}`;
    const cachedText = await idbGet<string>(key);
    if (typeof cachedText === 'string' && cachedText.length > 0) {
      return {
        paragraphs: htmlToPlainParagraphs(cachedText),
        source: 'cache',
        author: ed.author,
        rtl: Boolean(ed.rtl),
      };
    }
    try {
      const res = await fetch(`https://api.quran.com/api/v4/tafsirs/${ed.remoteId}/by_ayah/${safeS}:${safeA}`);
      if (!res.ok) return { paragraphs: [], source: 'unavailable', author: ed.author, rtl: Boolean(ed.rtl) };
      const json = await res.json();
      const raw = typeof json?.tafsir?.text === 'string' ? json.tafsir.text : '';
      if (!raw) return { paragraphs: [], source: 'unavailable', author: ed.author, rtl: Boolean(ed.rtl) };
      await idbSet(key, raw);
      return {
        paragraphs: htmlToPlainParagraphs(raw),
        source: 'online',
        author: ed.author,
        rtl: Boolean(ed.rtl),
      };
    } catch {
      return { paragraphs: [], source: 'unavailable', author: ed.author, rtl: Boolean(ed.rtl) };
    }
  }

  return { paragraphs: [], source: 'unavailable', author: ed.author, rtl: Boolean(ed.rtl) };
}

export async function fetchSurahTranslationEdition(
  editionId: TranslationEditionId,
  surahNumber: number
): Promise<Record<number, string>> {
  if (editionId === 'default') return {};
  const safeS = Math.min(114, Math.max(1, Math.round(surahNumber)));
  const key = `${TRANS_CACHE_PREFIX}${editionId}_${safeS}`;
  const cached = await idbGet<Record<number, string>>(key);
  if (cached && Object.keys(cached).length > 0) return cached;

  try {
    const res = await fetch(`https://api.alquran.cloud/v1/surah/${safeS}/${editionId}`);
    if (!res.ok) return {};
    const json = await res.json();
    const rawAyahs = json?.data?.ayahs;
    if (!Array.isArray(rawAyahs)) return {};
    const map: Record<number, string> = {};
    for (const a of rawAyahs) {
      const n = Number(a?.numberInSurah);
      if (Number.isInteger(n) && typeof a?.text === 'string') {
        map[n] = a.text;
      }
    }
    if (Object.keys(map).length > 0) {
      await idbSet(key, map);
    }
    return map;
  } catch {
    return {};
  }
}
