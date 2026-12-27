import { OFFLINE_SURAHS, type AyahData } from '../data/quranOffline';
import { SURAHS } from '../data/surahs';

const CACHE_PREFIX = 'iqraplus_surah_v1_';

export async function fetchSurahAyahs(surahNumber: number): Promise<{ ayahs: AyahData[]; source: 'offline' | 'cache' | 'online' }> {
  const safeNum = Math.min(114, Math.max(1, surahNumber));

  // 1. Check local cache first for instant offline-first UX
  try {
    const cached = localStorage.getItem(`${CACHE_PREFIX}${safeNum}`);
    if (cached) {
      const parsed = JSON.parse(cached) as AyahData[];
      if (Array.isArray(parsed) && parsed.length > 0) {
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
        try {
          localStorage.setItem(`${CACHE_PREFIX}${safeNum}`, JSON.stringify(ayahs));
        } catch {
          // quota full — still return fetched ayahs
        }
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
  const cacheKey = `iqraplus_tafsir_v1_${safeNum}`;
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached) as Record<number, string>;
  } catch {
    // ignore
  }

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
        try {
          localStorage.setItem(cacheKey, JSON.stringify(map));
        } catch {
          // ignore
        }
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

const PAGE_CACHE_PREFIX = 'iqraplus_page_v1_';

export async function fetchMushafPage(
  pageNumber: number
): Promise<{ page: number; ayahs: MushafPageAyah[]; source: 'offline' | 'cache' | 'online' }> {
  const safePage = Math.min(604, Math.max(1, Math.round(pageNumber)));

  try {
    const cached = localStorage.getItem(`${PAGE_CACHE_PREFIX}${safePage}`);
    if (cached) {
      const parsed = JSON.parse(cached) as MushafPageAyah[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { page: safePage, ayahs: parsed, source: 'cache' };
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    const res = await fetch(`https://api.alquran.cloud/v1/page/${safePage}/quran-uthmani`);
    if (res.ok) {
      const json = await res.json();
      const rawAyahs = json?.data?.ayahs;
      if (Array.isArray(rawAyahs) && rawAyahs.length > 0) {
        const ayahs: MushafPageAyah[] = rawAyahs.map(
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
              arabic: item.text,
              juz: item.juz ?? meta?.startJuz ?? 1,
            };
          }
        );
        try {
          localStorage.setItem(`${PAGE_CACHE_PREFIX}${safePage}`, JSON.stringify(ayahs));
        } catch {
          // quota full — still return fetched page
        }
        return { page: safePage, ayahs, source: 'online' };
      }
    }
  } catch {
    // fallback below
  }

  // Fallback for page 1 (Al-Fatihah) or bundled stub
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
