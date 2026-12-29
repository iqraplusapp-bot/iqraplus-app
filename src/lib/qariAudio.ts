/**
 * Verified public Qari audio playback helper (Mishary Rashid Alafasy via EveryAyah/Islamic Network CDN)
 * with graceful Web Speech API (speechSynthesis) fallback for isolated Hijaiyah letters or offline mode.
 *
 * Replaces frontend calls to the legacy server-side `/api/ai/tts` Gemini endpoint.
 */

const CUMULATIVE_AYAHS_BEFORE_SURAH: number[] = [
  0, 7, 293, 493, 669, 789, 954, 1160, 1235, 1364, 1473, 1596, 1707, 1750, 1802, 1901, 2029, 2140,
  2250, 2348, 2483, 2595, 2673, 2791, 2855, 2932, 3159, 3252, 3340, 3409, 3469, 3503, 3533, 3606,
  3660, 3705, 3788, 3970, 4058, 4133, 4218, 4272, 4325, 4414, 4473, 4510, 4545, 4583, 4612, 4630,
  4675, 4735, 4784, 4846, 4901, 4979, 5075, 5104, 5126, 5150, 5163, 5177, 5188, 5199, 5217, 5229,
  5241, 5271, 5323, 5375, 5419, 5447, 5475, 5495, 5551, 5591, 5622, 5672, 5712, 5758, 5800, 5829,
  5848, 5884, 5909, 5931, 5948, 5967, 5993, 6023, 6043, 6058, 6079, 6090, 6098, 6106, 6125, 6130,
  6138, 6146, 6157, 6168, 6176, 6179, 6188, 6193, 6197, 6204, 6207, 6213, 6216, 6221, 6225, 6230,
];

/**
 * Returns a verified public MP3 URL for a single Quran ayah (Mishary Rashid Alafasy, 128kbps).
 */
export function getVerifiedAyahAudioUrl(surahNumber: number, ayahNumber: number): string {
  const s = Math.max(1, Math.min(114, Math.round(surahNumber)));
  const a = Math.max(1, Math.round(ayahNumber));
  const globalAyah = (CUMULATIVE_AYAHS_BEFORE_SURAH[s - 1] ?? 0) + a;
  return `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalAyah}.mp3`;
}

/**
 * Plays a verified Qari audio URL (preferred URL first, then Islamic Network CDN fallback),
 * falling back smoothly to browser speechSynthesis when offline or unavailable.
 */
export function playArabicWithFallback(options: {
  text: string;
  preferredUrl?: string;
  surahNumber?: number;
  ayahNumber?: number;
  slow?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
  audioRef?: { current: HTMLAudioElement | null };
}): void {
  const { text, preferredUrl, surahNumber, ayahNumber, slow = false, onStart, onEnd, onError, audioRef } = options;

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
  if (preferredUrl && /^https:\/\//i.test(preferredUrl)) candidates.push(preferredUrl);
  if (surahNumber && ayahNumber) {
    const cdnUrl = getVerifiedAyahAudioUrl(surahNumber, ayahNumber);
    if (!candidates.includes(cdnUrl)) candidates.push(cdnUrl);
  }

  const tryCandidate = (idx: number) => {
    if (idx >= candidates.length) {
      speakFallback();
      return;
    }
    const audio = new Audio(candidates[idx]);
    audio.playbackRate = slow ? 0.78 : 1;
    audio.onended = () => onEnd?.();
    audio.onerror = () => tryCandidate(idx + 1);
    if (audioRef) audioRef.current = audio;
    onStart?.();
    audio.play().catch(() => tryCandidate(idx + 1));
  };

  tryCandidate(0);
}
