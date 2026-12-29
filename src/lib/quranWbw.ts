/**
 * Word-by-word (WBW) Quran translation, transliteration, and per-word audio helper.
 * Uses the public Quran.com v4 API with IndexedDB offline caching so each surah
 * stays available offline after first load.
 */
import { idbGet, idbSet } from './offlineDb';
import type { AppLanguage } from './i18n';

export interface WbwWord {
  position: number;
  arabic: string;
  translation: string;
  transliteration: string;
  audioUrl?: string;
}

export type SurahWbwMap = Record<number, WbwWord[]>;

const WBW_CACHE_PREFIX = 'iqraplus_wbw_v1_';
const AUDIO_BASE = 'https://audio.qurancdn.com/';

function resolveWbwLang(lang: AppLanguage): 'id' | 'en' {
  return lang === 'id' ? 'id' : 'en';
}

export async function fetchSurahWbw(
  surahNumber: number,
  language: AppLanguage
): Promise<SurahWbwMap> {
  const safeNum = Math.min(114, Math.max(1, Math.round(surahNumber)));
  const apiLang = resolveWbwLang(language);
  const key = `${WBW_CACHE_PREFIX}${apiLang}_${safeNum}`;

  const cached = await idbGet<SurahWbwMap>(key);
  if (cached && Object.keys(cached).length > 0) {
    return cached;
  }

  try {
    const url = `https://api.quran.com/api/v4/verses/by_chapter/${safeNum}?language=${apiLang}&words=true&word_fields=text_uthmani,translation,transliteration&per_page=300`;
    const res = await fetch(url);
    if (!res.ok) return {};
    const json = await res.json();
    const verses = json?.verses;
    if (!Array.isArray(verses)) return {};

    const map: SurahWbwMap = {};
    for (const v of verses) {
      const ayahNum = Number(v?.verse_number);
      if (!Number.isInteger(ayahNum) || !Array.isArray(v?.words)) continue;
      const words: WbwWord[] = [];
      for (const w of v.words) {
        if (w?.char_type_name === 'end') continue;
        const text = String(w?.text_uthmani ?? w?.text ?? '').trim();
        if (!text) continue;
        const rawAudio = typeof w?.audio_url === 'string' && w.audio_url.trim() ? w.audio_url.trim() : '';
        const audioUrl = rawAudio
          ? rawAudio.startsWith('http')
            ? rawAudio
            : `${AUDIO_BASE}${rawAudio.replace(/^\/+/, '')}`
          : undefined;
        words.push({
          position: Number(w?.position ?? words.length + 1),
          arabic: text,
          translation: String(w?.translation?.text ?? '').trim(),
          transliteration: String(w?.transliteration?.text ?? '').trim(),
          audioUrl,
        });
      }
      if (words.length > 0) map[ayahNum] = words;
    }

    if (Object.keys(map).length > 0) {
      await idbSet(key, map);
    }
    return map;
  } catch {
    return {};
  }
}

/**
 * Plays a single word's studio audio (from Quran.com CDN) with smooth
 * browser speechSynthesis fallback when offline or unavailable.
 */
export function playWbwWordAudio(options: {
  word: string;
  audioUrl?: string;
  audioRef?: { current: HTMLAudioElement | null };
  onStart?: () => void;
  onEnd?: () => void;
}): void {
  const { word, audioUrl, audioRef, onStart, onEnd } = options;

  if (audioRef?.current) {
    try {
      audioRef.current.pause();
    } catch {
      // ignore
    }
    audioRef.current = null;
  }

  const speakFallback = () => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utt = new SpeechSynthesisUtterance(word);
        utt.lang = 'ar-SA';
        utt.rate = 0.72;
        utt.onend = () => onEnd?.();
        utt.onerror = () => onEnd?.();
        window.speechSynthesis.cancel();
        onStart?.();
        window.speechSynthesis.speak(utt);
        return;
      }
    } catch {
      // ignore
    }
    onEnd?.();
  };

  if (audioUrl && /^https:\/\//i.test(audioUrl)) {
    const audio = new Audio(audioUrl);
    audio.onended = () => onEnd?.();
    audio.onerror = () => speakFallback();
    if (audioRef) audioRef.current = audio;
    onStart?.();
    audio.play().catch(() => speakFallback());
    return;
  }

  speakFallback();
}
