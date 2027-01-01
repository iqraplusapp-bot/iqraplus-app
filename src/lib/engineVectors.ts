// Shared engine-vectors helpers (https://sdk.quranlab.ai/skills/quranlab-sdk/ref/engine.md).
// Used by the offline unit test (tests/tajweedEngine.test.ts) and the in-browser live check
// (src/lib/engineVectorsLiveCheck.ts). Browser-safe: no node-only imports.
// A failure here is a fault in the engine, never in the vectors; tolerances are never loosened.

import type { EngineInput, EngineResult, MaddPreset, SitePreset, WordPreset } from './tajweedEngine';

export interface VectorTolerance {
  llr: number;
  probability: number;
  ratio: number;
  spans: number;
}

export interface VectorSite {
  i: number;
  window: number[];
  word: number;
  classes: Record<
    string,
    {
      alternative: number[];
      label: string;
      llr_log_probs: number;
      llr_inter1: number;
      fused: number;
    }
  >;
  flagged: Record<SitePreset, { classes: string[]; site_class: string | null }>;
}

export interface VectorCase {
  id: string;
  context: string;
  clip: string;
  kind: string;
  /** 'apple-bundled' clips are not part of the web model's own sample clips. */
  clip_set?: string | null;
  ayah: [number, number];
  input: EngineInput;
  calibration_changes: Record<string, unknown>;
  opt_in: string[];
  mutation?: { unit: number; from: number; to: number };
  must_flag: Record<SitePreset, [number, string][]>;
  path: number[];
  path_word: number[];
  sites: VectorSite[];
  words: {
    word: number;
    fused: number;
    label: string;
    class: string;
    flagged: Record<WordPreset, boolean>;
  }[];
  spans: [number, number, number][];
  madd: {
    short_vowel_median_frames: number | null;
    items: {
      i: number;
      class: string;
      scoring: number[];
      aared_at_stop: boolean;
      ratio: number | null;
      count: Record<MaddPreset, number | null>;
      flagged: Record<MaddPreset, boolean>;
    }[];
  };
  qalqalah: {
    i: number;
    p_burst: number | null;
    flagged: Record<MaddPreset, boolean>;
  }[];
  gemination: {
    i: number;
    p_held: number | null;
    flagged: Record<MaddPreset, boolean>;
  }[];
}

export interface EngineVectorsFile {
  format?: string;
  model?: {
    id?: string;
    version?: string;
    calibration_sha256?: string;
    contexts?: string[];
    default_context?: string;
  };
  tolerance: VectorTolerance;
  calibration: string;
  cases: VectorCase[];
}

export interface VectorCompareResult {
  failures: string[];
  maxLlrDiff: number;
  maxProbDiff: number;
  maxRatioDiff: number;
}

/**
 * Applies a case's `calibration_changes` (dot paths with a new value) to a copy of the
 * loaded calibration text. No changes: the text is returned untouched.
 */
export function applyCalibrationChanges(
  calibrationText: string,
  changes: Record<string, unknown> | undefined | null
): string {
  const entries = Object.entries(changes ?? {});
  if (entries.length === 0) return calibrationText;
  const clone = JSON.parse(calibrationText) as Record<string, unknown>;
  for (const [dotPath, value] of entries) {
    const parts = dotPath.split('.');
    let cur: Record<string, unknown> = clone;
    for (let i = 0; i < parts.length - 1; i++) {
      if (typeof cur[parts[i]] !== 'object' || cur[parts[i]] === null) {
        cur[parts[i]] = {};
      }
      cur = cur[parts[i]] as Record<string, unknown>;
    }
    cur[parts[parts.length - 1]] = value;
  }
  return JSON.stringify(clone);
}

/**
 * A `mutated` case's input: the unit at `mutation.unit` (counted without the word bars) is
 * `mutation.to` instead of `mutation.from`, and its lengthening entry and geminate mark are gone.
 */
export function applyMutationToInput(
  input: EngineInput,
  mutation: { unit: number; from: number; to: number }
): EngineInput {
  const units = [...input.units];
  let seen = -1;
  for (let idx = 0; idx < units.length; idx++) {
    if (units[idx] === 1) continue;
    seen++;
    if (seen === mutation.unit) {
      units[idx] = mutation.to;
      break;
    }
  }
  return {
    ...input,
    units,
    lengthening: (input.lengthening ?? []).filter((entry) => entry.unit !== mutation.unit),
    geminate: (input.geminate ?? []).filter((pos) => pos !== mutation.unit),
  };
}

/** The unit id at `unit` counted without the word bars (path P), or undefined. */
export function pathUnitAt(units: number[], unit: number): number | undefined {
  let seen = -1;
  for (const id of units) {
    if (id === 1) continue;
    seen++;
    if (seen === unit) return id;
  }
  return undefined;
}

/** Compares one engine result with its vector case, at the file's tolerances. */
export function compareEngineResult(
  c: VectorCase,
  got: EngineResult,
  tol: VectorTolerance
): VectorCompareResult {
  const failures: string[] = [];
  let maxLlrDiff = 0;
  let maxProbDiff = 0;
  let maxRatioDiff = 0;

  if (JSON.stringify(got.path) !== JSON.stringify(c.path)) {
    failures.push(`[${c.id}] path mismatch`);
  }
  if (JSON.stringify(got.spans) !== JSON.stringify(c.spans)) {
    const firstDiff = c.spans.findIndex((s, i) => JSON.stringify(s) !== JSON.stringify(got.spans[i]));
    failures.push(
      `[${c.id}] spans mismatch at ${firstDiff}: exp=${JSON.stringify(c.spans[firstDiff])} got=${JSON.stringify(got.spans[firstDiff])}`
    );
  }

  if (got.sites.length !== c.sites.length) {
    failures.push(`[${c.id}] site count mismatch: exp=${c.sites.length} got=${got.sites.length}`);
  } else {
    for (let i = 0; i < c.sites.length; i++) {
      const es = c.sites[i];
      const gs = got.sites[i];
      for (const [cls, er] of Object.entries(es.classes)) {
        const gr = gs.classes[cls];
        if (!gr) {
          failures.push(`[${c.id}] site ${es.i} missing class ${cls}`);
          continue;
        }
        const dA = Math.abs(gr.llr_log_probs - er.llr_log_probs);
        const dB = Math.abs(gr.llr_inter1 - er.llr_inter1);
        const dF = Math.abs(gr.fused - er.fused);
        maxLlrDiff = Math.max(maxLlrDiff, dA, dB, dF);
        if (dA > tol.llr || dB > tol.llr || dF > tol.llr) {
          failures.push(
            `[${c.id}] site ${es.i}.${cls} llr diff: A=${dA.toFixed(6)} B=${dB.toFixed(6)} F=${dF.toFixed(6)}`
          );
        }
        if (JSON.stringify(gr.alternative) !== JSON.stringify(er.alternative)) {
          failures.push(
            `[${c.id}] site ${es.i}.${cls} alt mismatch: exp=${JSON.stringify(er.alternative)} got=${JSON.stringify(gr.alternative)}`
          );
        }
      }
      if (JSON.stringify(gs.flagged) !== JSON.stringify(es.flagged)) {
        failures.push(
          `[${c.id}] site ${es.i} flagged mismatch: exp=${JSON.stringify(es.flagged)} got=${JSON.stringify(gs.flagged)}`
        );
      }
    }
  }

  for (const preset of ['strict', 'balanced', 'sensitive', 'very_sensitive'] as SitePreset[]) {
    if (JSON.stringify(got.must_flag[preset]) !== JSON.stringify(c.must_flag[preset])) {
      failures.push(
        `[${c.id}] must_flag.${preset} mismatch: exp=${JSON.stringify(c.must_flag[preset])} got=${JSON.stringify(got.must_flag[preset])}`
      );
    }
  }

  if (got.words.length !== c.words.length) {
    failures.push(`[${c.id}] words count mismatch: exp=${c.words.length} got=${got.words.length}`);
  } else {
    for (let i = 0; i < c.words.length; i++) {
      const ew = c.words[i];
      const gw = got.words[i];
      const dF = Math.abs(gw.fused - ew.fused);
      maxLlrDiff = Math.max(maxLlrDiff, dF);
      if (dF > tol.llr) {
        failures.push(
          `[${c.id}] word ${ew.word} fused diff=${dF.toFixed(6)} (exp=${ew.fused} got=${gw.fused})`
        );
      }
      if (JSON.stringify(gw.flagged) !== JSON.stringify(ew.flagged)) {
        failures.push(
          `[${c.id}] word ${ew.word} flagged mismatch: exp=${JSON.stringify(ew.flagged)} got=${JSON.stringify(gw.flagged)}`
        );
      }
    }
  }

  if (got.madd.short_vowel_median_frames !== c.madd.short_vowel_median_frames) {
    failures.push(
      `[${c.id}] madd median mismatch: exp=${c.madd.short_vowel_median_frames} got=${got.madd.short_vowel_median_frames}`
    );
  }
  if (got.madd.items.length !== c.madd.items.length) {
    failures.push(`[${c.id}] madd item count mismatch: exp=${c.madd.items.length} got=${got.madd.items.length}`);
  } else {
    for (let i = 0; i < c.madd.items.length; i++) {
      const em = c.madd.items[i];
      const gm = got.madd.items[i];
      if (em.ratio !== null && gm.ratio !== null) {
        const dr = Math.abs(gm.ratio - em.ratio);
        maxRatioDiff = Math.max(maxRatioDiff, dr);
        if (dr > tol.ratio) {
          failures.push(`[${c.id}] madd ${em.i} ratio diff=${dr.toFixed(6)}`);
        }
      } else if (em.ratio !== gm.ratio) {
        failures.push(`[${c.id}] madd ${em.i} ratio null mismatch`);
      }
      if (
        em.class !== gm.class ||
        em.aared_at_stop !== gm.aared_at_stop ||
        JSON.stringify(em.count) !== JSON.stringify(gm.count) ||
        JSON.stringify(em.flagged) !== JSON.stringify(gm.flagged)
      ) {
        failures.push(`[${c.id}] madd ${em.i} mismatch: exp=${JSON.stringify(em)} got=${JSON.stringify(gm)}`);
      }
    }
  }

  if (got.qalqalah.length !== c.qalqalah.length) {
    failures.push(`[${c.id}] qalqalah count mismatch`);
  } else {
    for (let i = 0; i < c.qalqalah.length; i++) {
      const eq = c.qalqalah[i];
      const gq = got.qalqalah[i];
      if (eq.p_burst !== null && gq.p_burst !== null) {
        const dp = Math.abs(gq.p_burst - eq.p_burst);
        maxProbDiff = Math.max(maxProbDiff, dp);
        if (dp > tol.probability) {
          failures.push(`[${c.id}] qalqalah ${eq.i} p_burst diff=${dp.toFixed(6)}`);
        }
      } else if (eq.p_burst !== gq.p_burst) {
        failures.push(`[${c.id}] qalqalah ${eq.i} null mismatch`);
      }
      if (JSON.stringify(eq.flagged) !== JSON.stringify(gq.flagged)) {
        failures.push(
          `[${c.id}] qalqalah ${eq.i} flagged mismatch: exp=${JSON.stringify(eq.flagged)} got=${JSON.stringify(gq.flagged)}`
        );
      }
    }
  }

  if (got.gemination.length !== c.gemination.length) {
    failures.push(`[${c.id}] gemination count mismatch`);
  } else {
    for (let i = 0; i < c.gemination.length; i++) {
      const eg = c.gemination[i];
      const gg = got.gemination[i];
      if (eg.p_held !== null && gg.p_held !== null) {
        const dp = Math.abs(gg.p_held - eg.p_held);
        maxProbDiff = Math.max(maxProbDiff, dp);
        if (dp > tol.probability) {
          failures.push(`[${c.id}] gemination ${eg.i} p_held diff=${dp.toFixed(6)}`);
        }
      } else if (eg.p_held !== gg.p_held) {
        failures.push(`[${c.id}] gemination ${eg.i} null mismatch`);
      }
      if (JSON.stringify(eg.flagged) !== JSON.stringify(gg.flagged)) {
        failures.push(
          `[${c.id}] gemination ${eg.i} flagged mismatch: exp=${JSON.stringify(eg.flagged)} got=${JSON.stringify(gg.flagged)}`
        );
      }
    }
  }

  return { failures, maxLlrDiff, maxProbDiff, maxRatioDiff };
}
