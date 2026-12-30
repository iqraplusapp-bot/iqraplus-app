import { OFFLINE_SURAHS, type AyahData } from '../data/quranOffline';
import { SURAHS } from '../data/surahs';
import { idbDeleteByPrefix, idbGet, idbListKeysByPrefix, idbSet } from './offlineDb';

const CACHE_PREFIX = 'iqraplus_surah_v1_';
const TAFSIR_PREFIX = 'iqraplus_tafsir_v1_';
const PAGE_CACHE_PREFIX = 'iqraplus_page_v2_';

const BISMILLAH_NORM_TOKENS = ['بسم', 'الله', 'الرحمن', 'الرحيم'];

function normalizeWordForBismillah(word: string): string {
  return word
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\uFEFF\u200B-\u200F]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .trim();
}

/**
 * Safely strips a prepended Bismillah from ayah 1 of surahs other than Al-Fatihah (1) and At-Tawbah (9),
 * regardless of diacritic ordering (e.g. alquran.cloud places shadda before fatha in ٱللَّهِ).
 */
export function stripLeadingBismillah(text: string, surahNumber: number, ayahNumber: number): string {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (surahNumber === 1 || surahNumber === 9 || ayahNumber !== 1) return cleaned;
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length <= 4) return cleaned;
  const firstFour = tokens.slice(0, 4).map(normalizeWordForBismillah);
  const matches = BISMILLAH_NORM_TOKENS.every((expected, idx) => {
    const got = firstFour[idx];
    return got === expected || (idx === 1 && got === 'لله');
  });
  if (matches) {
    return tokens.slice(4).join(' ').trim();
  }
  return cleaned;
}

export async function fetchSurahAyahs(surahNumber: number): Promise<{ ayahs: AyahData[]; source: 'offline' | 'cache' | 'online' }> {
  const safeNum = Math.min(114, Math.max(1, surahNumber));
  const key = `${CACHE_PREFIX}${safeNum}`;

  // 1. Check IndexedDB cache first (with one-time legacy localStorage read fallback)
  const idbCached = await idbGet<AyahData[]>(key);
  if (Array.isArray(idbCached) && idbCached.length > 0) {
    return { ayahs: idbCached, source: 'cache' };
  }

  try {
    const legacyRaw = localStorage.getItem(key);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as AyahData[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        idbSet(key, parsed).catch(() => {});
        return { ayahs: parsed, source: 'cache' };
      }
    }
  } catch {
    // ignore storage errors
  }

  // 2. Try equran.id v2 API (Kemenag RI Indonesian translation + audio)
  try {
    const res = await fetch(`https://equran.id/api/v2/surat/${safeNum}`);
    if (res.ok) {
      const json = await res.json();
      const list = json?.data?.ayat;
      if (Array.isArray(list) && list.length > 0) {
        const offlineMap = new Map((OFFLINE_SURAHS[safeNum] ?? []).map((a) => [a.number, a]));
        const ayahs: AyahData[] = list.map((item: {
          nomorAyat: number;
          teksArab: string;
          teksLatin: string;
          teksIndonesia: string;
          audio?: Record<string, string>;
        }) => {
          const fallback = offlineMap.get(item.nomorAyat);
          return {
            number: item.nomorAyat,
            arabic: item.teksArab,
            latin: item.teksLatin,
            translation: item.teksIndonesia,
            tafsir: fallback?.tafsir,
            vocab: fallback?.vocab,
            audioUrl: item.audio?.['05'] || item.audio?.['01'] || undefined,
          };
        });
        await idbSet(key, ayahs);
        return { ayahs, source: 'online' };
      }
    }
  } catch {
    // fallback below
  }

  // 3. Fallback to bundled offline surah data
  if (OFFLINE_SURAHS[safeNum]) {
    return { ayahs: OFFLINE_SURAHS[safeNum], source: 'offline' };
  }

  // 4. Graceful offline stub instructing connection for first-time download
  const meta = SURAHS.find((s) => s.number === safeNum);
  return {
    ayahs: [
      {
        number: 1,
        arabic: 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ',
        latin: 'Bismillāhir-raḥmānir-raḥīm',
        translation: `Surah ${meta?.name ?? safeNum} belum tersimpan di cache offline perangkat. Sambungkan internet sekali untuk mengunduh seluruh ${meta?.ayahCount ?? ''} ayat agar dapat dibaca offline.`,
      },
    ],
    source: 'offline',
  };
}

export async function fetchSurahTafsir(surahNumber: number): Promise<Record<number, string>> {
  const safeNum = Math.min(114, Math.max(1, surahNumber));
  const cacheKey = `${TAFSIR_PREFIX}${safeNum}`;
  const cached = await idbGet<Record<number, string>>(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(`https://equran.id/api/v2/tafsir/${safeNum}`);
    if (res.ok) {
      const json = await res.json();
      const list = json?.data?.tafsir;
      if (Array.isArray(list)) {
        const map: Record<number, string> = {};
        for (const item of list) {
          map[item.ayat] = item.teks;
        }
        await idbSet(cacheKey, map);
        return map;
      }
    }
  } catch {
    // ignore
  }

  const fallback: Record<number, string> = {};
  for (const a of OFFLINE_SURAHS[safeNum] ?? []) {
    if (a.tafsir) fallback[a.number] = a.tafsir;
  }
  return fallback;
}

export interface MushafPageAyah {
  surahNumber: number;
  surahName: string;
  surahArabicName: string;
  number: number; // ayah number inside surah
  arabic: string;
  juz: number;
}

export async function fetchMushafPage(
  pageNumber: number
): Promise<{ page: number; ayahs: MushafPageAyah[]; source: 'offline' | 'cache' | 'online' }> {
  const safePage = Math.min(604, Math.max(1, Math.round(pageNumber)));
  const key = `${PAGE_CACHE_PREFIX}${safePage}`;

  const idbCached = await idbGet<MushafPageAyah[]>(key);
  if (Array.isArray(idbCached) && idbCached.length > 0) {
    return { page: safePage, ayahs: idbCached, source: 'cache' };
  }

  try {
    const res = await fetch(`https://api.alquran.cloud/v1/page/${safePage}/quran-uthmani`);
    if (res.ok) {
      const json = await res.json();
      const rawAyahs = json?.data?.ayahs;
      if (Array.isArray(rawAyahs) && rawAyahs.length > 0) {
        const baseAyahs: MushafPageAyah[] = rawAyahs.map(
          (item: {
            numberInSurah: number;
            text: string;
            juz?: number;
            surah: { number: number; englishName?: string; name?: string };
          }) => {
            const meta = SURAHS.find((s) => s.number === item.surah.number);
            return {
              surahNumber: item.surah.number,
              surahName: meta?.name ?? item.surah.englishName ?? `Surah ${item.surah.number}`,
              surahArabicName: meta?.arabicName ?? item.surah.name ?? '',
              number: item.numberInSurah,
              arabic: stripLeadingBismillah(item.text, item.surah.number, item.numberInSurah),
              juz: item.juz ?? meta?.startJuz ?? 1,
            };
          }
        );

        // Enrich with equran.id (Mushaf Standar Indonesia) so every page carries complete waqf signs
        // and clean ayah-1 text without duplicate Bismillah prefixes.
        const uniqueSurahs = Array.from(new Set(baseAyahs.map((a) => a.surahNumber)));
        const surahTextMaps = new Map<number, Map<number, string>>();
        await Promise.all(
          uniqueSurahs.map(async (sNum) => {
            try {
              const sRes = await fetchSurahAyahs(sNum);
              if (sRes.source === 'online' || sRes.source === 'cache') {
                const map = new Map<number, string>();
                for (const ay of sRes.ayahs) {
                  map.set(ay.number, ay.arabic);
                }
                surahTextMaps.set(sNum, map);
              }
            } catch {
              // keep alquran.cloud text already stripped of leading Bismillah
            }
          })
        );

        const ayahs: MushafPageAyah[] = baseAyahs.map((a) => {
          const enriched = surahTextMaps.get(a.surahNumber)?.get(a.number);
          const finalArabic = enriched
            ? stripLeadingBismillah(enriched, a.surahNumber, a.number)
            : a.arabic;
          return { ...a, arabic: finalArabic };
        });

        await idbSet(key, ayahs);
        return { page: safePage, ayahs, source: 'online' };
      }
    }
  } catch {
    // fallback below
  }

  if (safePage === 1 && OFFLINE_SURAHS[1]) {
    const meta = SURAHS[0];
    return {
      page: 1,
      ayahs: OFFLINE_SURAHS[1].map((a) => ({
        surahNumber: 1,
        surahName: meta.name,
        surahArabicName: meta.arabicName,
        number: a.number,
        arabic: a.arabic,
        juz: 1,
      })),
      source: 'offline',
    };
  }

  if (safePage === 604 && OFFLINE_SURAHS[112] && OFFLINE_SURAHS[113] && OFFLINE_SURAHS[114]) {
    const merged: MushafPageAyah[] = [];
    for (const num of [112, 113, 114]) {
      const meta = SURAHS.find((s) => s.number === num)!;
      for (const a of OFFLINE_SURAHS[num]) {
        merged.push({
          surahNumber: num,
          surahName: meta.name,
          surahArabicName: meta.arabicName,
          number: a.number,
          arabic: a.arabic,
          juz: 30,
        });
      }
    }
    return { page: 604, ayahs: merged, source: 'offline' };
  }

  return {
    page: safePage,
    ayahs: [
      {
        surahNumber: 1,
        surahName: 'Al-Fatihah',
        surahArabicName: 'الفاتحة',
        number: 1,
        arabic: 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ',
        juz: 1,
      },
    ],
    source: 'offline',
  };
}

export interface OfflineCacheStats {
  surahCount: number;
  tafsirCount: number;
  pageCount: number;
  bundledCount: number;
}

export async function getOfflineCacheStats(): Promise<OfflineCacheStats> {
  const [surahKeys, tafsirKeys, pageKeys] = await Promise.all([
    idbListKeysByPrefix(CACHE_PREFIX),
    idbListKeysByPrefix(TAFSIR_PREFIX),
    idbListKeysByPrefix(PAGE_CACHE_PREFIX),
  ]);
  return {
    surahCount: surahKeys.length,
    tafsirCount: tafsirKeys.length,
    pageCount: pageKeys.length,
    bundledCount: Object.keys(OFFLINE_SURAHS).length,
  };
}

export async function getCachedSurahNumbers(): Promise<number[]> {
  const keys = await idbListKeysByPrefix(CACHE_PREFIX);
  const nums = new Set<number>(Object.keys(OFFLINE_SURAHS).map(Number).filter((n) => n >= 1 && n <= 114));
  for (const k of keys) {
    const parsed = Number(k.slice(CACHE_PREFIX.length));
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 114) nums.add(parsed);
  }
  return Array.from(nums).sort((a, b) => a - b);
}

export async function downloadSurahPack(
  surahNumbers: number[],
  onProgress?: (done: number, total: number, currentName: string) => void
): Promise<{ ok: number; failed: number }> {
  let ok = 0;
  let failed = 0;
  const total = surahNumbers.length;
  for (let i = 0; i < total; i++) {
    const num = surahNumbers[i];
    const meta = SURAHS.find((s) => s.number === num);
    onProgress?.(i, total, meta?.name ?? `Surah ${num}`);
    const res = await fetchSurahAyahs(num);
    if (res.source === 'online' || res.source === 'cache') {
      ok++;
    } else if (OFFLINE_SURAHS[num]) {
      await idbSet(`${CACHE_PREFIX}${num}`, OFFLINE_SURAHS[num]);
      ok++;
    } else {
      failed++;
    }
  }
  onProgress?.(total, total, '');
  return { ok, failed };
}

export async function clearOfflineQuranCache(): Promise<void> {
  await Promise.all([
    idbDeleteByPrefix(CACHE_PREFIX),
    idbDeleteByPrefix(TAFSIR_PREFIX),
    idbDeleteByPrefix(PAGE_CACHE_PREFIX),
  ]);
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(CACHE_PREFIX) || k.startsWith(TAFSIR_PREFIX) || k.startsWith(PAGE_CACHE_PREFIX))) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
