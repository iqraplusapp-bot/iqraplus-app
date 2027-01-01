import type { EngineResult } from './tajweedEngine';
import type { NabrWordHighlightState } from './nabrTracker';
import type { TilawaWordHighlightState } from './tilawaClient';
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
 * Unified visual highlight palette shared across Nabr Live (Pro) and
 * Quran Lab TajweedFormer (Free) so both engines look identical on the Mushaf.
 */
export const MUSHAF_HIGHLIGHT_CLASSES: Record<MushafWordHighlight, string> = {
  none: 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05]',
  pending:
    'bg-sky-100 dark:bg-sky-900/60 text-sky-950 dark:text-sky-50 ring-2 ring-sky-500 dark:ring-sky-400 shadow-sm',
  confirmed:
    'bg-emerald-100/85 dark:bg-emerald-900/45 text-emerald-950 dark:text-emerald-100',
  incorrect:
    'bg-rose-100 dark:bg-rose-900/50 text-rose-950 dark:text-rose-100 underline decoration-wavy decoration-rose-600 dark:decoration-rose-400 underline-offset-4',
  skipped:
    'bg-orange-100 dark:bg-orange-900/50 text-orange-950 dark:text-orange-100 underline decoration-dotted decoration-orange-600 dark:decoration-orange-400 underline-offset-4',
  review:
    'bg-rose-100 dark:bg-rose-900/50 text-rose-950 dark:text-rose-100 underline decoration-wavy decoration-rose-600 dark:decoration-rose-400 underline-offset-4',
};

export const MUSHAF_HIGHLIGHT_SWATCHES = [
  { key: 'confirmed', swatchClass: 'bg-emerald-400 dark:bg-emerald-500', textClass: 'text-emerald-700 dark:text-emerald-300' },
  { key: 'pending', swatchClass: 'bg-sky-400 dark:bg-sky-500', textClass: 'text-sky-700 dark:text-sky-300' },
  { key: 'skipped', swatchClass: 'bg-orange-400 dark:bg-orange-500', textClass: 'text-orange-700 dark:text-orange-300' },
  { key: 'review', swatchClass: 'bg-rose-400 dark:bg-rose-500', textClass: 'text-rose-700 dark:text-rose-300' },
] as const;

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
  tilawaState?: TilawaWordHighlightState | null;
}): { status: MushafWordHighlight; reason?: string; active: boolean } {
  const { surahNumber, ayahNumber, wordIndex, engineResult, engineRef, nabrState, tilawaState } = opts;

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

  if (tilawaState) {
    // Tilawa v6 WordRef uses 1-based surah:ayah:word keys matching Nabr and buildQuranWordOrdinals().
    const key = `${surahNumber}:${ayahNumber}:${wordIndex + 1}`;
    const active = tilawaState.activeKey === key;
    if (tilawaState.skippedKeys.has(key)) {
      return { status: 'skipped', active };
    }
    if (tilawaState.incorrectKeys.has(key)) {
      const firstMistake = tilawaState.mistakesByKey.get(key)?.[0];
      return {
        status: 'incorrect',
        reason: firstMistake?.message || 'Tilawa',
        active,
      };
    }
    if (tilawaState.confirmedKeys.has(key)) {
      return { status: 'confirmed', active };
    }
    if (tilawaState.pendingKeys.has(key) || active) {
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
