/**
 * Verified public Qari audio playback helper supporting Alafasy, Al-Husary,
 * Al-Minshawi, and As-Sudais via Islamic Network CDN + EveryAyah fallback,
 * plus Cache API offline MP3 storage for Juz 'Amma and graceful Web Speech API
 * fallback for isolated Hijaiyah letters or uncached offline mode.
 *
 * Replaces frontend calls to the legacy server-side `/api/ai/tts` Gemini endpoint.
 */
import { SURAHS } from '../data/surahs';
import { getQariOption, loadReaderPrefs, type QariId } from './readerPrefs';

export const QARI_AUDIO_CACHE_NAME = 'iqraplus-qari-audio-v1';

const CUMULATIVE_AYAHS_BEFORE_SURAH: number[] = [
  0, 7, 293, 493, 669, 789, 954, 1160, 1235, 1364, 1473, 1596, 1707, 1750, 1802, 1901, 2029, 2140,
  2250, 2348, 2483, 2595, 2673, 2791, 2855, 2932, 3159, 3252, 3340, 3409, 3469, 3503, 3533, 3606,
  3660, 3705, 3788, 3970, 4058, 4133, 4218, 4272, 4325, 4414, 4473, 4510, 4545, 4583, 4612, 4630,
  4675, 4735, 4784, 4846, 4901, 4979, 5075, 5104, 5126, 5150, 5163, 5177, 5188, 5199, 5217, 5229,
  5241, 5271, 5323, 5375, 5419, 5447, 5475, 5495, 5551, 5591, 5622, 5672, 5712, 5758, 5800, 5829,
  5848, 5884, 5909, 5931, 5948, 5967, 5993, 6023, 6043, 6058, 6079, 6090, 6098, 6106, 6125, 6130,
  6138, 6146, 6157, 6168, 6176, 6179, 6188, 6193, 6197, 6204, 6207, 6213, 6216, 6221, 6225, 6230,
];

function pad3(n: number): string {
  return String(Math.max(1, Math.round(n))).padStart(3, '0');
}

/**
 * Returns verified public MP3 URLs for a single Quran ayah in the selected Qari's voice.
 * Primary: Islamic Network CDN. Fallback: EveryAyah CDN.
 */
export function getVerifiedAyahAudioUrls(
  surahNumber: number,
  ayahNumber: number,
  qariId?: QariId
): string[] {
  const s = Math.max(1, Math.min(114, Math.round(surahNumber)));
  const a = Math.max(1, Math.round(ayahNumber));
  const globalAyah = (CUMULATIVE_AYAHS_BEFORE_SURAH[s - 1] ?? 0) + a;
  const qari = getQariOption(qariId ?? loadReaderPrefs().qari);

  return [
    `https://cdn.islamic.network/quran/audio/${qari.bitrate}/${qari.islamicNetworkEdition}/${globalAyah}.mp3`,
    `https://everyayah.com/data/${qari.everyAyahFolder}/${pad3(s)}${pad3(a)}.mp3`,
  ];
}

export function getVerifiedAyahAudioUrl(
  surahNumber: number,
  ayahNumber: number,
  qariId?: QariId
): string {
  return getVerifiedAyahAudioUrls(surahNumber, ayahNumber, qariId)[0];
}

/**
 * Returns all Juz 'Amma (surahs 78–114) primary MP3 URLs for the specified Qari.
 */
export function getJuzAmmaAudioManifest(qariId: QariId): { surahNumber: number; surahName: string; ayahNumber: number; url: string }[] {
  const items: { surahNumber: number; surahName: string; ayahNumber: number; url: string }[] = [];
  for (let s = 78; s <= 114; s++) {
    const meta = SURAHS.find((x) => x.number === s);
    const count = meta?.ayahCount ?? 0;
    for (let a = 1; a <= count; a++) {
      items.push({
        surahNumber: s,
        surahName: meta?.name ?? `Surah ${s}`,
        ayahNumber: a,
        url: getVerifiedAyahAudioUrl(s, a, qariId),
      });
    }
  }
  return items;
}

export async function getCachedAudioStats(qariId: QariId): Promise<{
  cached: number;
  total: number;
  allCachedCount: number;
}> {
  const manifest = getJuzAmmaAudioManifest(qariId);
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { cached: 0, total: manifest.length, allCachedCount: 0 };
  }
  try {
    const cache = await caches.open(QARI_AUDIO_CACHE_NAME);
    const keys = await cache.keys();
    const keySet = new Set(keys.map((req) => req.url));
    let cached = 0;
    for (const item of manifest) {
      if (keySet.has(item.url)) cached++;
    }
    return { cached, total: manifest.length, allCachedCount: keySet.size };
  } catch {
    return { cached: 0, total: manifest.length, allCachedCount: 0 };
  }
}

export async function downloadJuzAmmaAudio(
  qariId: QariId,
  onProgress?: (done: number, total: number, currentLabel: string) => void,
  signal?: AbortSignal
): Promise<{ ok: number; failed: number; aborted: boolean }> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { ok: 0, failed: 0, aborted: false };
  }
  const manifest = getJuzAmmaAudioManifest(qariId);
  const total = manifest.length;
  const cache = await caches.open(QARI_AUDIO_CACHE_NAME);
  const existing = new Set((await cache.keys()).map((r) => r.url));

  let ok = 0;
  let failed = 0;
  let done = 0;
  let nextIdx = 0;
  const concurrency = 4;

  const worker = async () => {
    while (nextIdx < total) {
      if (signal?.aborted) return;
      const item = manifest[nextIdx++];
      if (existing.has(item.url)) {
        ok++;
        done++;
        if (done % 6 === 0 || done === total) {
          onProgress?.(done, total, `${item.surahName} : ${item.ayahNumber}`);
        }
        continue;
      }
      try {
        const res = await fetch(item.url, { mode: 'cors', signal });
        if (res.ok) {
          await cache.put(item.url, res.clone());
          existing.add(item.url);
          ok++;
        } else {
          failed++;
        }
      } catch {
        if (signal?.aborted) return;
        failed++;
      }
      done++;
      if (done % 4 === 0 || done === total) {
        onProgress?.(done, total, `${item.surahName} : ${item.ayahNumber}`);
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { ok, failed, aborted: Boolean(signal?.aborted) };
}

export async function clearQariAudioCache(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    await caches.delete(QARI_AUDIO_CACHE_NAME);
  } catch {
    // ignore
  }
}

async function resolveCachedBlobUrl(urls: string[]): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await caches.open(QARI_AUDIO_CACHE_NAME);
    for (const url of urls) {
      const match = await cache.match(url);
      if (match) {
        const blob = await match.blob();
        if (blob.size > 0) return URL.createObjectURL(blob);
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Plays a verified Qari audio URL (checking the offline Cache API first, then
 * the selected Qari's CDN URLs, preferredUrl fallback, and Alafasy fallback),
 * falling back smoothly to browser speechSynthesis when offline or unavailable.
 */
export function playArabicWithFallback(options: {
  text: string;
  preferredUrl?: string;
  surahNumber?: number;
  ayahNumber?: number;
  qariId?: QariId;
  slow?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
  audioRef?: { current: HTMLAudioElement | null };
}): void {
  const {
    text,
    preferredUrl,
    surahNumber,
    ayahNumber,
    qariId,
    slow = false,
    onStart,
    onEnd,
    onError,
    audioRef,
  } = options;

  if (audioRef?.current) {
    try {
      audioRef.current.pause();
    } catch {
      // ignore
    }
    audioRef.current = null;
  }

  let cancelled = false;
  let objectUrlToRevoke: string | null = null;

  const cleanupObjectUrl = () => {
    if (objectUrlToRevoke) {
      try {
        URL.revokeObjectURL(objectUrlToRevoke);
      } catch {
        // ignore
      }
      objectUrlToRevoke = null;
    }
  };

  const speakFallback = () => {
    cleanupObjectUrl();
    if (cancelled) return;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = 'ar-SA';
        utt.rate = slow ? 0.58 : 0.82;
        utt.onend = () => onEnd?.();
        utt.onerror = () => {
          onEnd?.();
          onError?.();
        };
        window.speechSynthesis.cancel();
        onStart?.();
        window.speechSynthesis.speak(utt);
        return;
      }
    } catch {
      // ignore
    }
    onEnd?.();
    onError?.();
  };

  const candidates: string[] = [];
  const activeQari = qariId ?? loadReaderPrefs().qari;

  if (surahNumber && ayahNumber) {
    for (const url of getVerifiedAyahAudioUrls(surahNumber, ayahNumber, activeQari)) {
      if (!candidates.includes(url)) candidates.push(url);
    }
  }
  if (preferredUrl && /^https:\/\//i.test(preferredUrl) && !candidates.includes(preferredUrl)) {
    candidates.push(preferredUrl);
  }
  if (surahNumber && ayahNumber && activeQari !== 'Alafasy') {
    for (const url of getVerifiedAyahAudioUrls(surahNumber, ayahNumber, 'Alafasy')) {
      if (!candidates.includes(url)) candidates.push(url);
    }
  }

  const playUrl = (src: string, onFail: () => void) => {
    if (cancelled) return;
    const audio = new Audio(src);
    audio.playbackRate = slow ? 0.78 : 1;
    audio.onended = () => {
      cleanupObjectUrl();
      if (!cancelled) onEnd?.();
    };
    audio.onerror = () => {
      if (!cancelled) onFail();
    };
    const origPause = audio.pause.bind(audio);
    audio.pause = () => {
      cancelled = true;
      cleanupObjectUrl();
      origPause();
    };
    if (audioRef) audioRef.current = audio;
    onStart?.();
    audio.play().catch(() => {
      if (!cancelled) onFail();
    });
  };

  const tryCandidate = (idx: number) => {
    if (cancelled) return;
    if (idx >= candidates.length) {
      speakFallback();
      return;
    }
    playUrl(candidates[idx], () => tryCandidate(idx + 1));
  };

  // Check offline Cache API first so downloaded Juz 'Amma MP3s play instantly offline
  resolveCachedBlobUrl(candidates)
    .then((blobUrl) => {
      if (cancelled) {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        return;
      }
      if (blobUrl) {
        objectUrlToRevoke = blobUrl;
        playUrl(blobUrl, () => {
          cleanupObjectUrl();
          tryCandidate(0);
        });
      } else {
        tryCandidate(0);
      }
    })
    .catch(() => {
      if (!cancelled) tryCandidate(0);
    });
}

export function updateMediaSession(params: {
  title: string;
  artist: string;
  album?: string;
  onPlay?: () => void;
  onPause?: () => void;
  onStop?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    const ms = navigator.mediaSession;
    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: params.title,
        artist: params.artist,
        album: params.album ?? 'iqra+',
        artwork: [{ src: '/icon.svg', sizes: '512x512', type: 'image/svg+xml' }],
      });
    }
    ms.playbackState = 'playing';
    const bind = (action: MediaSessionAction, fn?: () => void) => {
      try {
        ms.setActionHandler(action, fn ?? null);
      } catch {
        // unsupported action on this browser
      }
    };
    bind('play', params.onPlay);
    bind('pause', params.onPause);
    bind('stop', params.onStop ?? params.onPause);
    bind('previoustrack', params.onPrev);
    bind('nexttrack', params.onNext);
  } catch {
    // ignore media session errors
  }
}

export function clearMediaSession(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = 'paused';
  } catch {
    // ignore
  }
}
