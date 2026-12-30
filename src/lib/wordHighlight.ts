import type { EngineResult } from './tajweedEngine';
import type { NabrWordHighlightState } from './nabrTracker';
import { isStandaloneWaqfToken, splitWordAndWaqf } from './tajwid';

/**
 * Maps the whitespace tokens of an ayah to 0-based Quranic word ordinals.
 * Waqf-only glyph tokens get -1 so they never shift Nabr's word numbering.
 */
export function buildQuranWordOrdinals(tokens: readonly string[]): number[] {
  let next = 0;
  return tokens.map((tok) => {
    if (isStandaloneWaqfToken(tok)) return -1;
    const { base } = splitWordAndWaqf(tok);
    if (!base) return -1;
    return next++;
  });
}

export type MushafWordHighlight =
  | 'none'
  | 'confirmed'
  | 'pending'
  | 'incorrect'
  | 'skipped'
  | 'review';

/**
 * Pure mapper converting authoritative engine outputs onto mushaf word badges.
 * - Quran Lab TajweedFormer: post-take EngineResult flags keyed by 0-based word index.
 * - Nabr Live (Pro): TILAWA_RESULT word ids `surah:ayah:word` (1-based), see nabrTracker.ts.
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
  /** 0-based index among the ayah's Quranic words (waqf-only glyphs excluded). */
  wordIndex: number;
  engineResult: EngineResult | null;
  engineRef: { surahNumber: number; ayahNumber: number } | null;
  nabrState: NabrWordHighlightState | null;
}): { status: MushafWordHighlight; reason?: string; active: boolean } {
  const { surahNumber, ayahNumber, wordIndex, engineResult, engineRef, nabrState } = opts;

  if (nabrState) {
    // Stable word id: surah:ayah:word, all 1-based (matches Nabr QRCWord and the Hafs word-by-word edition).
    const key = `${surahNumber}:${ayahNumber}:${wordIndex + 1}`;
    const active = nabrState.activeKey === key;
    if (nabrState.skippedKeys.has(key)) {
      return { status: 'skipped', active };
    }
    if (nabrState.incorrectKeys.has(key)) {
      const firstMistake = nabrState.mistakesByKey.get(key)?.[0];
      return { status: 'incorrect', reason: firstMistake?.message || 'Nabr', active };
    }
    if (nabrState.confirmedKeys.has(key)) {
      return { status: 'confirmed', active };
    }
    if (nabrState.pendingKeys.has(key) || active) {
      return { status: 'pending', active };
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
      return { status: 'review', reason: flagged.join(', '), active: false };
    }
  }

  return { status: 'none', active: false };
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
