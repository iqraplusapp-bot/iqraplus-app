import type { EngineResult } from './tajweedEngine';
import type { NabrWordHighlightState } from '../components/NabrTahsinPanel';

export type MushafWordHighlight = 'none' | 'confirmed' | 'pending' | 'review';

/**
 * Pure mapper converting authoritative engine outputs onto mushaf word badges.
 * - Quran Lab TajweedFormer: post-take EngineResult flags keyed by 0-based word index.
 * - Nabr Pro Live: TILAWA_RESULT events keyed by 1-based `${verse}:${word}`.
 * Never uses LLM outputs or decoded-text diffs.
 */
export function getEngineFlaggedWordMap(result: EngineResult | null): Map<number, string[]> {
  const map = new Map<number, string[]>();
  if (!result) return map;

  const push = (wordIdx: number, note: string) => {
    if (wordIdx < 0) return;
    const prev = map.get(wordIdx) ?? [];
    prev.push(note);
    map.set(wordIdx, prev);
  };

  for (const f of result.activeSiteFlags) {
    push(f.word, `${f.siteClass} (${f.label})`);
  }
  for (const f of result.activeMaddFlags) {
    push(f.word, `madd (${f.maddClass})`);
  }
  for (const f of result.activeQalqalahFlags) {
    push(f.word, `qalqalah`);
  }
  for (const f of result.activeGeminationFlags) {
    push(f.word, `gemination`);
  }
  for (const f of result.activeWordFlags) {
    push(f.word, f.label);
  }
  return map;
}

export function getWordHighlightStatus(opts: {
  surahNumber: number;
  ayahNumber: number;
  wordIndex: number; // 0-based index within ayah
  engineResult: EngineResult | null;
  engineRef: { surahNumber: number; ayahNumber: number } | null;
  nabrState: NabrWordHighlightState | null;
}): { status: MushafWordHighlight; reason?: string } {
  const { surahNumber, ayahNumber, wordIndex, engineResult, engineRef, nabrState } = opts;

  if (nabrState && nabrState.surahNumber === surahNumber) {
    const key = `${ayahNumber}:${wordIndex + 1}`;
    if (nabrState.substitutedKeys.includes(key)) {
      return { status: 'review', reason: 'Nabr' };
    }
    if (nabrState.pendingKeys.includes(key)) {
      return { status: 'pending', reason: 'Nabr' };
    }
    if (nabrState.confirmedKeys.includes(key)) {
      return { status: 'confirmed', reason: 'Nabr' };
    }
  }

  if (
    engineResult &&
    engineRef &&
    engineRef.surahNumber === surahNumber &&
    engineRef.ayahNumber === ayahNumber
  ) {
    const flagged = getEngineFlaggedWordMap(engineResult).get(wordIndex);
    if (flagged && flagged.length > 0) {
      return { status: 'review', reason: flagged.join(', ') };
    }
  }

  return { status: 'none' };
}

export function countEngineFlags(result: EngineResult | null): number {
  if (!result) return 0;
  return (
    result.activeSiteFlags.length +
    result.activeMaddFlags.length +
    result.activeQalqalahFlags.length +
    result.activeGeminationFlags.length +
    result.activeWordFlags.length
  );
}
