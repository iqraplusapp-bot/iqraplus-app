import {
  TajweedClient,
  TajweedError,
  type TajweedClip,
  type TajweedDiagnosis,
  type TajweedHeads,
  type TajweedModel,
  type TajweedSession,
} from '@quran-lab/tajweedformer';
import type { EngineHeads, EngineInput, LengtheningEntry } from './tajweedEngine';

export const ENGINE_HEAD_NAMES = [
  'log_probs',
  'inter1_log_probs',
  'timing_log_probs',
  'attr_qalqalah',
  'gem',
] as const;

export type QuranLabKeyIssue = 'missing' | 'wrong_token_type' | 'invalid_format' | null;

export function getQuranLabKey(): string {
  return (import.meta.env.VITE_QURANLAB_KEY ?? '').trim();
}

export function getQuranLabKeyIssue(): QuranLabKeyIssue {
  const key = getQuranLabKey();
  if (!key) return 'missing';
  if (key.startsWith('qls_v1_') || key.startsWith('qla_v1_')) return 'wrong_token_type';
  if (!key.startsWith('qlk_v1_')) return 'invalid_format';
  return null;
}

export function isQuranLabConfigured(): boolean {
  return getQuranLabKeyIssue() === null;
}

export function formatTajweedError(err: unknown): string {
  if (err instanceof TajweedError) {
    if (err.code === 'needs_connection') {
      return 'Connect to the internet and try again.';
    }
    if (err.code === 'download_failed') {
      return 'Try again later.';
    }
    if (err.code === 'microphone_denied') {
      return 'Microphone permission denied. Allow microphone access to recite.';
    }
    if (err.code === 'microphone_unavailable') {
      return 'No microphone available on this device.';
    }
    if (err.code === 'sdk_too_old') {
      return 'SDK version too low. Update @quran-lab/tajweedformer to continue.';
    }
    return err.message || err.code;
  }
  return err instanceof Error ? err.message : 'Unable to start TajweedFormer SDK.';
}

let clientPromise: Promise<TajweedClient> | null = null;
let modelPromise: Promise<TajweedModel> | null = null;
let prefetchStarted = false;

export async function getTajweedClient(): Promise<TajweedClient> {
  const issue = getQuranLabKeyIssue();
  if (issue === 'missing') {
    throw new Error('VITE_QURANLAB_KEY is not configured in .env.local.');
  }
  if (issue === 'wrong_token_type') {
    throw new Error(
      'VITE_QURANLAB_KEY uses a setup/assistant token instead of a web app key (qlk_v1_...). Update VITE_QURANLAB_KEY in Settings > Secrets or .env.local.'
    );
  }
  if (issue === 'invalid_format') {
    throw new Error('VITE_QURANLAB_KEY is not a valid Quran Lab web app key.');
  }
  const key = getQuranLabKey();
  if (!clientPromise) {
    clientPromise = TajweedClient.create({ key }).catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}

/** Kick off model download ahead of first recitation (safe no-op if already downloaded or missing key). */
export function prefetchTajweedModel(
  onProgress?: (progress: { bytesDone: number; bytesTotal: number }) => void
): void {
  if (prefetchStarted || !isQuranLabConfigured()) return;
  prefetchStarted = true;
  getTajweedClient()
    .then((client) => client.prefetch({ onProgress }))
    .catch(() => {
      // Allow retry when learner explicitly taps Listen
      prefetchStarted = false;
    });
}

export async function getTajweedModel(): Promise<TajweedModel> {
  if (!modelPromise) {
    modelPromise = getTajweedClient()
      .then((client) => client.model())
      .catch((err) => {
        modelPromise = null;
        throw err;
      });
  }
  return modelPromise;
}

export async function startTajweedListen(
  model: TajweedModel,
  options?: {
    from?: TajweedClip;
    endOnSilenceMs?: number;
    pace?: 'realTime' | 'fast';
    backend?: 'auto' | 'cpu';
    context?: string;
  }
): Promise<TajweedSession> {
  return model.listen({
    from: options?.from,
    endOnSilenceMs: options?.endOnSilenceMs ?? 1500,
    pace: options?.pace,
    backend: options?.backend,
    context: options?.context,
    heads: [...ENGINE_HEAD_NAMES],
  });
}

export function extractEngineHeads(takeHeads: TajweedHeads): EngineHeads | null {
  const logProbs = takeHeads.get('log_probs');
  const inter1 = takeHeads.get('inter1_log_probs');
  const timing = takeHeads.get('timing_log_probs');
  const qalqalah = takeHeads.get('attr_qalqalah');
  const gem = takeHeads.get('gem');
  if (!logProbs || !inter1 || !timing || !qalqalah || !gem) return null;
  return {
    log_probs: { frames: logProbs.frames, classes: logProbs.classes, values: logProbs.values },
    inter1_log_probs: { frames: inter1.frames, classes: inter1.classes, values: inter1.values },
    timing_log_probs: { frames: timing.frames, classes: timing.classes, values: timing.values },
    attr_qalqalah: { frames: qalqalah.frames, classes: qalqalah.classes, values: qalqalah.values },
    gem: { frames: gem.frames, classes: gem.classes, values: gem.values },
  };
}

/**
 * Load expected ayah units (and optional madd/geminate table from the SDK's reference pack)
 * without any bundled 150 MB dataset.
 */
export async function loadReferenceInput(
  model: TajweedModel,
  surah: number,
  ayah: number
): Promise<EngineInput | null> {
  if (!model.reference) return null;
  const refUnits = await model.reference.units(surah, ayah);
  const input: EngineInput = {
    units: refUnits.units,
    words: refUnits.words,
  };

  try {
    if (!model.reference.isDownloaded) {
      await model.reference.fetch();
    }
    const refWords = await model.reference.words(surah, ayah);
    const lengthening: LengtheningEntry[] = [];
    const geminate: number[] = [];

    // Compute each unit's index in path P (units without word bar id 1)
    let pIndex = 0;
    for (const w of refWords) {
      const wordPStart = pIndex;
      for (let u = 0; u < w.units.length; u++) {
        if (w.flags[u]?.geminate) {
          geminate.push(wordPStart + u);
        }
      }
      for (const m of w.madd) {
        if (!m.maddLetter) continue;
        lengthening.push({
          unit: wordPStart + m.unit,
          class: m.maddClass,
          scoring: m.accepted.length > 0 ? m.accepted : m.allowed,
        });
      }
      pIndex += w.units.length;
    }

    input.lengthening = lengthening;
    input.geminate = geminate;
  } catch {
    // Fallback cleanly to units-only when reference pack cannot be fetched offline
  }

  return input;
}

export async function runTajweedDiagnose(): Promise<TajweedDiagnosis> {
  const client = await getTajweedClient();
  return client.diagnose();
}

export type { TajweedClip, TajweedDiagnosis, TajweedModel, TajweedSession };
