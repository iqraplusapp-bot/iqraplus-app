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
