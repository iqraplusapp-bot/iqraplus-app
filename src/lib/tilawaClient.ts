/**
 * Client-side adapter for @tilawa/core v3 (Tilawa v6 on-device engine).
 *
 * - Lazy-loaded via dynamic `import('@tilawa/core/web')` so users who pick
 *   Gemini, Nabr, or TajweedFormer pay 0 KB bundle overhead.
 * - Runs strictly in single-threaded WASM SIMD mode when not cross-origin isolated
 *   (no COOP/COEP headers required — preserves TajweedFormer iframe, Google Sign-In
 *   popup, and external Qari MP3s).
 * - Model weights (~41.7 MB total) are cached automatically in the browser Cache API
 *   (`tilawa-models-v6`). Zero backend services or API keys required.
 * - Strictly isolated from @quran-lab/tajweedformer and src/lib/tajweedEngine.ts.
 */
import type {
  CheckerEvent,
  EngineEvent,
  ErrorClass,
  MaddDetail,
  TrackerState,
  WordRef,
} from '@tilawa/core';
import type { LoadProgress, PreparedMicrophone, Tilawa } from '@tilawa/core/web';
import type { AppLanguage } from './i18n';

export type TilawaSessionMode = 'memorization' | 'free';

export const TILAWA_CACHE_NAME = 'tilawa-models-v6';
export const TILAWA_ORT_WASM_URL = 'https://tilawa.dev/v6/runtime/ort/1.30.0/';

export interface TilawaMistake {
  id: string;
  key: string;
  surah: number;
  ayah: number;
  /** 1-based word index matching Nabr / Hafs word ordinals. */
  word: number;
  errorClass: ErrorClass;
  expected?: string;
  observed?: string;
  confidence: number;
  isOmission: boolean;
  provisionalDue?: boolean;
  madd?: MaddDetail;
  message: string;
}

export interface TilawaWordHighlightState {
  sessionId: number;
  mode: TilawaSessionMode;
  surahNumber: number;
  startAyah: number;
  confirmedKeys: ReadonlySet<string>;
  pendingKeys: ReadonlySet<string>;
  skippedKeys: ReadonlySet<string>;
  incorrectKeys: ReadonlySet<string>;
  /** Set of `surah:ayah` identifiers confirmed in this session (mirrors SDK ayahsRecited). */
  ayahsRecited: ReadonlySet<string>;
  mistakesByKey: ReadonlyMap<string, TilawaMistake[]>;
  mistakes: TilawaMistake[];
  /** 1-based word key currently tracked (`surah:ayah:word`). */
  activeKey: string | null;
  position: WordRef | null;
  trackerState: TrackerState;
  away: WordRef | null;
  supportedClasses: readonly ErrorClass[];
  modelVersion: string | null;
  updatedAt: number;
}

export function tilawaWordKey(surah: number, ayah: number, word: number): string {
  return `${surah}:${ayah}:${word}`;
}

export function parseTilawaWordKey(key: string): WordRef | null {
  const parts = key.split(':').map(Number);
  if (parts.length !== 3 || !parts.every((n) => Number.isFinite(n) && n > 0)) return null;
  return { surah: parts[0], ayah: parts[1], word: parts[2] };
}

export function isTilawaOmissionClass(errorClass: ErrorClass): boolean {
  return errorClass === 'omitted_word' || errorClass === 'skipped_passage';
}

export function formatTilawaErrorLabel(
  errorClass: ErrorClass,
  language: AppLanguage = 'id',
  madd?: MaddDetail
): string {
  if (errorClass === 'madd_natural' && madd) {
    const exp =
      madd.expected.min === madd.expected.max
        ? `${madd.expected.min}`
        : `${madd.expected.min}–${madd.expected.max}`;
    const held = Math.round(madd.held * 10) / 10;
    if (language === 'en') {
      return `Madd ${madd.direction === 'short' ? 'too short' : 'too long'} (~${held} vs ${exp} counts)`;
    }
    if (language === 'ar') {
      return `المد ${madd.direction === 'short' ? 'قصير' : 'زائد'} (~${held} من ${exp} حركات)`;
    }
    return `Mad ${madd.direction === 'short' ? 'kurang panjang' : 'terlalu panjang'} (~${held} dari ${exp} harakat)`;
  }

  const labels: Record<ErrorClass, { id: string; en: string; ar: string }> = {
    wrong_word: { id: 'Kata tertukar', en: 'Wrong word', ar: 'كلمة خاطئة' },
    omitted_word: { id: 'Kata terlewat', en: 'Omitted word', ar: 'كلمة محذوفة' },
    added_word: { id: 'Kata berlebih', en: 'Added word', ar: 'كلمة زائدة' },
    skipped_passage: { id: 'Bagian terlewat', en: 'Skipped passage', ar: 'مقطع متروك' },
    short_vowel: { id: 'Harakat pendek', en: 'Short vowel', ar: 'حركة قصيرة' },
    long_vowel: { id: 'Vokal panjang / mad', en: 'Long vowel', ar: 'حرف مد' },
    vowel_length: { id: 'Panjang vokal', en: 'Vowel length', ar: 'طول الحركة' },
    consonant_h_ha: { id: 'Makhraj ه / ح', en: 'Ha (ه / ح)', ar: 'مخرج ه / ح' },
    consonant_ain_hamza: { id: 'Makhraj ع / ء', en: 'Ain / Hamza', ar: 'مخرج ع / ء' },
    consonant_sad_sin: { id: 'Makhraj ص / س', en: 'Sad / Sin', ar: 'مخرج ص / س' },
    consonant_dad_dal: { id: 'Makhraj ض / د', en: 'Dad / Dal', ar: 'مخرج ض / د' },
    consonant_ta_ta: { id: 'Makhraj ط / ت', en: 'Ta (ط / ت)', ar: 'مخرج ط / ت' },
    consonant_qaf_kaf: { id: 'Makhraj ق / ك', en: 'Qaf / Kaf', ar: 'مخرج ق / ك' },
    consonant_dhal_zay: { id: 'Makhraj ذ / ز', en: 'Dhal / Zay', ar: 'مخرج ذ / ز' },
    consonant_tha_sin: { id: 'Makhraj ث / س', en: 'Tha / Sin', ar: 'مخرج ث / س' },
    consonant_zha_dhal: { id: 'Makhraj ظ / ذ', en: 'Zha / Dhal', ar: 'مخرج ظ / ذ' },
    consonant_kha_ha: { id: 'Makhraj خ / ح', en: 'Kha / Ha', ar: 'مخرج خ / ح' },
    consonant_shin_sin: { id: 'Makhraj ش / س', en: 'Shin / Sin', ar: 'مخرج ش / س' },
    consonant_other: { id: 'Pelafalan huruf', en: 'Consonant sound', ar: 'نطق حرف' },
    missing_shadda: { id: 'Tasydid kurang', en: 'Missing shadda', ar: 'شدّة ناقصة' },
    madd_natural: { id: 'Panjang mad', en: 'Madd length', ar: 'مقدار المد' },
    tafkheem: { id: 'Tafkhim (tebal/tipis)', en: 'Tafkheem', ar: 'تفخيم' },
    ghunna: { id: 'Ghunnah (dengung)', en: 'Ghunna', ar: 'غنّة' },
    qalqalah: { id: 'Qalqalah', en: 'Qalqalah', ar: 'قلقلة' },
  };
  return labels[errorClass]?.[language] ?? errorClass.replace(/_/g, ' ');
}

export function createInitialTilawaState(
  sessionId: number,
  surahNumber: number,
  startAyah: number,
  mode: TilawaSessionMode = 'memorization'
): TilawaWordHighlightState {
  return {
    sessionId,
    mode,
    surahNumber,
    startAyah,
    confirmedKeys: new Set(),
    pendingKeys: new Set(),
    skippedKeys: new Set(),
    incorrectKeys: new Set(),
    ayahsRecited: new Set(),
    mistakesByKey: new Map(),
    mistakes: [],
    activeKey: null,
    position: null,
    trackerState: 'acquiring',
    away: null,
    supportedClasses: [],
    modelVersion: null,
    updatedAt: Date.now(),
  };
}

function rebuildMistakeMaps(mistakes: TilawaMistake[]): {
  skippedKeys: Set<string>;
  incorrectKeys: Set<string>;
  mistakesByKey: Map<string, TilawaMistake[]>;
} {
  const skippedKeys = new Set<string>();
  const incorrectKeys = new Set<string>();
  const mistakesByKey = new Map<string, TilawaMistake[]>();
  for (const m of mistakes) {
    if (m.isOmission) skippedKeys.add(m.key);
    else incorrectKeys.add(m.key);
    const list = mistakesByKey.get(m.key) ?? [];
    list.push(m);
    mistakesByKey.set(m.key, list);
  }
  return { skippedKeys, incorrectKeys, mistakesByKey };
}

/**
 * Pure immutable reducer mapping `@tilawa/core` events into Mushaf highlight state.
 * Strictly honors the Tilawa v6 CheckerState contract:
 * - Never displays `suspected` events (except provisional `due: true` omissions).
 * - Shows `confirmed` findings immediately.
 * - Withdraws mistakes that resolve to `resolved` or `uncertain` (self-corrections).
 */
export function applyTilawaEvent(
  prev: TilawaWordHighlightState,
  event: EngineEvent,
  language: AppLanguage = 'id'
): TilawaWordHighlightState {
  if (event.type === 'capabilities') {
    return {
      ...prev,
      supportedClasses: Array.isArray(event.supported) ? event.supported : prev.supportedClasses,
      modelVersion: event.modelVersion || prev.modelVersion,
      updatedAt: Date.now(),
    };
  }

  if (event.type === 'position') {
    const confirmedKeys = new Set(prev.confirmedKeys);
    const pendingKeys = new Set<string>();
    const ayahsRecited = new Set(prev.ayahsRecited);

    if (Array.isArray(event.withdrawn)) {
      for (const w of event.withdrawn) {
        confirmedKeys.delete(tilawaWordKey(w.surah, w.ayah, w.word));
      }
    }

    const top = event.observed[0];
    let activeKey = prev.activeKey;
    let position = prev.position;

    if (top) {
      const topKey = tilawaWordKey(top.word.surah, top.word.ayah, top.word.word);
      activeKey = topKey;
      position = top.word;

      if (event.state === 'locked') {
        confirmedKeys.add(topKey);
        ayahsRecited.add(`${top.word.surah}:${top.word.ayah}`);
        // Backfill single-ayah span words covered prior to current word
        if (top.span.start.surah === top.word.surah && top.span.start.ayah === top.word.ayah) {
          for (let w = top.span.start.word; w <= top.word.word; w += 1) {
            confirmedKeys.add(tilawaWordKey(top.word.surah, top.word.ayah, w));
          }
        } else {
          // Cross-ayah lock: mark span start and current ayah words from word 1
          confirmedKeys.add(tilawaWordKey(top.span.start.surah, top.span.start.ayah, top.span.start.word));
          ayahsRecited.add(`${top.span.start.surah}:${top.span.start.ayah}`);
          for (let w = 1; w <= top.word.word; w += 1) {
            confirmedKeys.add(tilawaWordKey(top.word.surah, top.word.ayah, w));
          }
        }
      } else if (event.state !== 'lost') {
        pendingKeys.add(topKey);
      }
    }

    if (event.previousWordSupport) {
      const pw = event.previousWordSupport.word;
      confirmedKeys.add(tilawaWordKey(pw.surah, pw.ayah, pw.word));
      ayahsRecited.add(`${pw.surah}:${pw.ayah}`);
    }

    return {
      ...prev,
      confirmedKeys,
      pendingKeys,
      ayahsRecited,
      activeKey,
      position,
      trackerState: event.state,
      away: event.away ?? null,
      updatedAt: Date.now(),
    };
  }

  if (event.type === 'checker') {
    return applyTilawaCheckerEvent(prev, event, language);
  }

  return prev;
}

function applyTilawaCheckerEvent(
  prev: TilawaWordHighlightState,
  event: CheckerEvent,
  language: AppLanguage
): TilawaWordHighlightState {
  // Never surface non-due suspected working states
  if (event.state === 'suspected' && !event.due) {
    return prev;
  }

  if (event.state === 'resolved' || event.state === 'uncertain') {
    const filtered = prev.mistakes.filter((m) => m.id !== event.id);
    if (filtered.length === prev.mistakes.length) return prev;
    const { skippedKeys, incorrectKeys, mistakesByKey } = rebuildMistakeMaps(filtered);
    return {
      ...prev,
      mistakes: filtered,
      skippedKeys,
      incorrectKeys,
      mistakesByKey,
      updatedAt: Date.now(),
    };
  }

  // `confirmed` or provisional `suspected` with `due: true`
  const key = tilawaWordKey(event.location.surah, event.location.ayah, event.location.word);
  const entry: TilawaMistake = {
    id: event.id,
    key,
    surah: event.location.surah,
    ayah: event.location.ayah,
    word: event.location.word,
    errorClass: event.errorClass,
    expected: event.expected,
    observed: event.observed,
    confidence: event.confidence,
    isOmission: isTilawaOmissionClass(event.errorClass),
    provisionalDue: event.state === 'suspected' && Boolean(event.due),
    madd: event.madd,
    message: formatTilawaErrorLabel(event.errorClass, language, event.madd),
  };

  const nextMistakes = prev.mistakes.filter((m) => m.id !== event.id);
  nextMistakes.push(entry);
  const { skippedKeys, incorrectKeys, mistakesByKey } = rebuildMistakeMaps(nextMistakes);
  return {
    ...prev,
    mistakes: nextMistakes,
    skippedKeys,
    incorrectKeys,
    mistakesByKey,
    updatedAt: Date.now(),
  };
}

let tilawaPromise: Promise<Tilawa> | null = null;

export async function isTilawaModelCached(): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const cache = await window.caches.open(TILAWA_CACHE_NAME);
    const keys = await cache.keys();
    return keys.some((req) => req.url.includes('model.onnx') || req.url.includes('tilawa-v6-lite'));
  } catch {
    return false;
  }
}

export async function loadTilawaEngine(options?: {
  onProgress?: (progress: LoadProgress) => void;
  signal?: AbortSignal;
}): Promise<Tilawa> {
  if (!tilawaPromise) {
    tilawaPromise = (async () => {
      const mod = await import('@tilawa/core/web');
      const instance = await mod.createTilawa({
        providers: ['wasm'],
        threads: 1,
        telemetry: false,
        wasmPaths: TILAWA_ORT_WASM_URL,
        onProgress: options?.onProgress,
        signal: options?.signal,
      });
      return instance;
    })().catch((err) => {
      tilawaPromise = null;
      throw err;
    });
  }
  return tilawaPromise;
}

export async function disposeTilawaEngine(): Promise<void> {
  if (!tilawaPromise) return;
  const current = tilawaPromise;
  tilawaPromise = null;
  try {
    const instance = await current;
    await instance.dispose();
  } catch {
    // ignore disposal error
  }
}

/**
 * Acquires AudioContext + MediaStream synchronously inside the user's tap gesture
 * (required on iOS Safari before awaiting the first ~42 MB WASM/model download).
 * Matches `@tilawa/core/web`'s `PreparedMicrophone` contract with zero upfront bundle cost.
 */
export function prepareTilawaMicSync(): PreparedMicrophone {
  if (typeof window === 'undefined') {
    throw Object.assign(new Error('No microphone API in this environment'), { reason: 'unavailable' });
  }
  if (!navigator?.mediaDevices?.getUserMedia) {
    if (window.isSecureContext === false) {
      throw Object.assign(new Error('Tilawa microphone requires HTTPS or localhost.'), {
        reason: 'insecure-context',
      });
    }
    throw Object.assign(new Error('No microphone API in this environment'), { reason: 'unavailable' });
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw Object.assign(new Error('AudioContext is not supported in this browser.'), {
      reason: 'unavailable',
    });
  }
  const context = new AudioCtx();
  void context.resume().catch(() => {});
  const stream = navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });
  stream.catch(() => {});
  let released = false;
  return {
    context,
    stream,
    release() {
      if (released) return;
      released = true;
      void stream.then(
        (s) => s.getTracks().forEach((t) => t.stop()),
        () => {}
      );
      void context.close().catch(() => {});
    },
  };
}

export function formatTilawaErrorMessage(err: unknown, language: AppLanguage = 'id'): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err);
  const reason = (err as { reason?: string })?.reason;

  if (reason === 'denied' || msg.toLowerCase().includes('permission')) {
    return language === 'en'
      ? 'Microphone permission denied. Allow microphone access to recite.'
      : language === 'ar'
        ? 'تم رفض إذن الميكروفون. اسمح بالوصول للبدء.'
        : 'Izin mikrofon ditolak. Izinkan akses mikrofon untuk mulai membaca.';
  }
  if (reason === 'unavailable') {
    return language === 'en'
      ? 'No microphone available on this device.'
      : language === 'ar'
        ? 'لا يوجد ميكروفون متاح على هذا الجهاز.'
        : 'Tidak ada mikrofon yang tersedia di perangkat ini.';
  }
  if (reason === 'insecure-context') {
    return language === 'en'
      ? 'Tilawa offline microphone requires HTTPS or localhost.'
      : language === 'ar'
        ? 'يتطلب ميكروفون Tilawa اتصال HTTPS أو localhost.'
        : 'Mikrofon Tilawa memerlukan koneksi HTTPS atau localhost.';
  }
  if (name === 'ModelIntegrityError') {
    return language === 'en'
      ? 'Downloaded Tilawa model failed integrity verification. Retry to download cleanly.'
      : language === 'ar'
        ? 'فشل التحقق من سلامة نموذج Tilawa. أعد المحاولة للتحميل مجدداً.'
        : 'Integritas file model Tilawa tidak valid. Silakan coba unduh ulang.';
  }
  if (name === 'ModelBudgetError') {
    return language === 'en'
      ? 'Tilawa model exceeded device storage or memory budget.'
      : language === 'ar'
        ? 'تجاوز نموذج Tilawa سعة الذاكرة أو التخزين المتاحة.'
        : 'Ukuran model Tilawa melebihi kapasitas memori atau penyimpanan perangkat.';
  }
  if (name === 'TilawaLoadError' || msg.toLowerCase().includes('fetch')) {
    return language === 'en'
      ? 'Could not download Tilawa offline model (~42 MB). Check your connection and retry.'
      : language === 'ar'
        ? 'تعذّر تحميل نموذج Tilawa (~42 ميجابايت). تحقق من الاتصال وحاول مجدداً.'
        : 'Gagal mengunduh model offline Tilawa (~42 MB). Periksa koneksi internet lalu coba lagi.';
  }
  return msg || 'Tilawa SDK tidak dapat dijalankan saat ini.';
}
