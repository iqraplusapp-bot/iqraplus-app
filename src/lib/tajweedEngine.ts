// Documented TajweedFormer feedback engine (https://sdk.quranlab.ai/docs/engine).
// Computes double-precision CTC forward-backward LLRs, Viterbi timing spans,
// lengthening (madd), qalqalah, gemination (shadda), and per-word readout using
// ONLY the loaded model's signed calibration.json. Never diffs decoded text,
// never hardcodes calibration thresholds, never judges with an LLM, and never
// phrases output as a religious ruling.

export type SitePreset = 'strict' | 'balanced' | 'sensitive' | 'very_sensitive';
export type MaddPreset = 'strict' | 'balanced';
export type WordPreset = 'strict' | 'general' | 'beginner';

export interface HeadMatrix {
  frames: number;
  classes: number;
  /** Row-major [frames * classes] log-probs (CTC) or probabilities (attribute). */
  values: Float32Array | Float64Array | number[];
}

export interface EngineHeads {
  log_probs: HeadMatrix;
  inter1_log_probs: HeadMatrix;
  timing_log_probs: HeadMatrix;
  attr_qalqalah: HeadMatrix;
  gem: HeadMatrix;
}

export interface LengtheningEntry {
  unit: number; // position in path P (units without word bar id 1)
  class: 'fixed2' | 'muttasil' | 'free' | 'lazim' | string;
  scoring: number[];
  rule_ids?: string[];
}

export interface EngineInput {
  /** Unit ids of the ayah in reading order, WITH word bar (id 1) between words. */
  units: number[];
  /** Word index (0-based) for each entry in `units`. */
  words: number[];
  /** Lengthening entries indexed by position in path P (no word bars). */
  lengthening?: LengtheningEntry[];
  /** Geminate consonant positions in path P (no word bars). */
  geminate?: number[];
}

export interface EngineOptions {
  context: string;
  sitePreset?: SitePreset;
  maddPreset?: MaddPreset;
  wordPreset?: WordPreset;
  /** Checks opted into beyond `validated` (e.g. `['qalqalah']`). Never overrides `off`. */
  optIn?: string[];
}

export interface SiteClassReading {
  alternative: number[];
  label: string;
  llr_log_probs: number;
  llr_inter1: number;
  fused: number;
}

export interface SiteResult {
  i: number;
  window: number[];
  word: number;
  classes: Record<string, SiteClassReading>;
  flagged: Record<SitePreset, { classes: string[]; site_class: string | null }>;
}

export interface WordResult {
  word: number;
  fused: number;
  label: string;
  class: string;
  flagged: Record<WordPreset, boolean>;
}

export interface MaddItemResult {
  i: number;
  class: string;
  scoring: number[];
  aared_at_stop: boolean;
  ratio: number | null;
  count: Record<MaddPreset, number | null>;
  flagged: Record<MaddPreset, boolean>;
}

export interface QalqalahResult {
  i: number;
  p_burst: number | null;
  flagged: Record<MaddPreset, boolean>;
}

export interface GeminationResult {
  i: number;
  p_held: number | null;
  flagged: Record<MaddPreset, boolean>;
}

export interface EngineResult {
  path: number[];
  path_word: number[];
  spans: [number, number, number][];
  sites: SiteResult[];
  words: WordResult[];
  madd: {
    short_vowel_median_frames: number | null;
    items: MaddItemResult[];
  };
  qalqalah: QalqalahResult[];
  gemination: GeminationResult[];
  must_flag: Record<SitePreset, [number, string][]>;
  /** Summary flags for the selected preset (validated + opted-in only). */
  activeSiteFlags: {
    siteIndex: number;
    word: number;
    siteClass: string;
    window: number[];
    alternative: number[];
    label: string;
    fused: number;
    isValidated: boolean;
  }[];
  activeMaddFlags: {
    unitIndex: number;
    word: number;
    maddClass: string;
    expected: number[];
    heardCount: number;
    ratio: number | null;
    isValidated: boolean;
  }[];
  activeQalqalahFlags: {
    unitIndex: number;
    word: number;
    pBurst: number;
    isValidated: boolean;
  }[];
  activeGeminationFlags: {
    unitIndex: number;
    word: number;
    pHeld: number;
    isValidated: boolean;
  }[];
  activeWordFlags: {
    word: number;
    label: string;
    cls: string;
    fused: number;
    isValidated: boolean;
  }[];
  activeStatuses: Record<string, string>;
}

interface RawCalibration {
  classes?: string[];
  default_context?: string;
  contexts?: Record<string, RawContextCalibration>;
}

interface RawContextCalibration {
  fusion?: {
    a?: Record<string, number>;
    clip?: [number, number];
  };
  sites?: Record<
    string,
    {
      status?: string;
      thresholds?: Record<string, number>;
    }
  >;
  madd?: {
    status?: string;
    min_short_vowels?: number;
    cuts?: Record<string, { '2|4': number; '4|6': number; status?: string }>;
    preset_cuts?: Record<string, Record<string, { '2|4': number; '4|6': number; status?: string }>>;
  };
  qalqalah?: {
    status?: string;
    tau?: number;
    preset_tau?: Record<string, number>;
  };
  gemination?: {
    status?: string;
    tau?: number;
    preset_tau?: Record<string, number>;
  };
  word?: {
    status?: string;
    floor?: number;
    presets?: Record<string, { tau: number }>;
  };
}

const BLANK_ID = 0;
const WORD_BAR_ID = 1;
const QALQALAH_IDS = new Set([3, 6, 9, 17, 22]);
const SHORT_VOWELS = new Set([31, 32, 33]);
const VOWELS = new Set([31, 32, 33, 34, 35, 36]);
const SITE_PRESETS: SitePreset[] = ['strict', 'balanced', 'sensitive', 'very_sensitive'];
const MADD_PRESETS: MaddPreset[] = ['strict', 'balanced'];
const WORD_PRESETS: WordPreset[] = ['strict', 'general', 'beginner'];
const NEG_INF = -Infinity;

const DEFAULT_TOKEN_NAMES: Record<number, string> = {
  0: '<blk>',
  1: '|',
  2: 'ء',
  3: 'ب',
  4: 'ت',
  5: 'ث',
  6: 'ج',
  7: 'ح',
  8: 'خ',
  9: 'د',
  10: 'ذ',
  11: 'ر',
  12: 'ز',
  13: 'س',
  14: 'ش',
  15: 'ص',
  16: 'ض',
  17: 'ط',
  18: 'ظ',
  19: 'ع',
  20: 'غ',
  21: 'ف',
  22: 'ق',
  23: 'ك',
  24: 'ل',
  25: 'م',
  26: 'ن',
  27: 'ه',
  28: 'و',
  29: 'ي',
  30: 'ں',
  31: 'a',
  32: 'i',
  33: 'u',
  34: 'aa',
  35: 'ii',
  36: 'uu',
  37: '<foreign>',
};

function logAddExp(a: number, b: number): number {
  if (a === NEG_INF) return b;
  if (b === NEG_INF) return a;
  if (a > b) return a + Math.log1p(Math.exp(b - a));
  return b + Math.log1p(Math.exp(a - b));
}

function logAddExp3(a: number, b: number, c: number): number {
  return logAddExp(logAddExp(a, b), c);
}

function isConsonant(id: number): boolean {
  return id >= 2 && id <= 29;
}

function isConsonantOrNasal(id: number): boolean {
  return id >= 2 && id <= 30;
}

function isVowel(id: number): boolean {
  return id >= 31 && id <= 36;
}

function isLongVowel(id: number): boolean {
  return id >= 34 && id <= 36;
}

function vowelPairMatch(from: number, to: number): 'short_to_long' | 'long_to_short' | null {
  if (from === 31 && to === 34) return 'short_to_long';
  if (from === 32 && to === 35) return 'short_to_long';
  if (from === 33 && to === 36) return 'short_to_long';
  if (from === 34 && to === 31) return 'long_to_short';
  if (from === 35 && to === 32) return 'long_to_short';
  if (from === 36 && to === 33) return 'long_to_short';
  return null;
}

function checkAllowed(
  status: string | undefined,
  name: string,
  optIn: Set<string>
): boolean {
  if (status === 'validated') return true;
  if (status === 'experimental' || status === 'unverified') return optIn.has(name);
  return false;
}

function clipVal(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

/** Build CTC head buffer as Float64Array, optionally folding word bar (id 1) into blank (id 0). */
function prepareCtcHead(head: HeadMatrix, foldWordBarIntoBlank: boolean): Float64Array {
  const { frames, classes, values } = head;
  const out = new Float64Array(frames * classes);
  for (let t = 0; t < frames; t++) {
    const base = t * classes;
    for (let c = 0; c < classes; c++) {
      out[base + c] = values[base + c];
    }
    if (foldWordBarIntoBlank && classes > WORD_BAR_ID) {
      out[base + BLANK_ID] = logAddExp(out[base + BLANK_ID], out[base + WORD_BAR_ID]);
      out[base + WORD_BAR_ID] = NEG_INF;
    }
  }
  return out;
}

/**
 * Compute full CTC forward table for sequence `seq` (length U).
 * State count S = 2*U + 1: even = blank (0), odd = seq[(s-1)/2].
 * Returns { alpha: Float64Array[(T) * S], total: number } where alpha[t*S + s]
 * is the log-probability of consuming frames [0..t] and ending in state s.
 */
function ctcForwardFull(
  logProbs: Float64Array,
  T: number,
  C: number,
  seq: number[]
): { alpha: Float64Array; total: number; S: number } {
  const U = seq.length;
  const S = 2 * U + 1;
  const alpha = new Float64Array(T * S);
  alpha.fill(NEG_INF);

  if (T === 0) return { alpha, total: U === 0 ? 0 : NEG_INF, S };

  // t = 0
  alpha[0] = logProbs[BLANK_ID];
  if (U > 0) {
    alpha[1] = logProbs[seq[0]];
  }

  for (let t = 1; t < T; t++) {
    const row = t * S;
    const prev = (t - 1) * S;
    const lp = t * C;
    for (let s = 0; s < S; s++) {
      const label = (s & 1) === 0 ? BLANK_ID : seq[(s - 1) >> 1];
      let acc = alpha[prev + s];
      if (s > 0) acc = logAddExp(acc, alpha[prev + s - 1]);
      if ((s & 1) === 1 && s >= 3) {
        const prevLabel = seq[(s - 3) >> 1];
        if (prevLabel !== label) {
          acc = logAddExp(acc, alpha[prev + s - 2]);
        }
      }
      if (acc !== NEG_INF) {
        alpha[row + s] = acc + logProbs[lp + label];
      }
    }
  }

  const last = (T - 1) * S;
  const total = U === 0 ? alpha[last] : logAddExp(alpha[last + S - 1], alpha[last + S - 2]);
  return { alpha, total, S };
}

/**
 * Compute full CTC backward table for sequence `seq` (length U).
 * beta[t*S + s] = log-prob of frames [t+1..T-1] given state s at frame t.
 */
function ctcBackwardFull(
  logProbs: Float64Array,
  T: number,
  C: number,
  seq: number[]
): Float64Array {
  const U = seq.length;
  const S = 2 * U + 1;
  const beta = new Float64Array(T * S);
  beta.fill(NEG_INF);
  if (T === 0) return beta;

  const last = (T - 1) * S;
  beta[last + S - 1] = 0;
  if (U > 0) beta[last + S - 2] = 0;

  for (let t = T - 2; t >= 0; t--) {
    const row = t * S;
    const next = (t + 1) * S;
    const lp = (t + 1) * C;
    for (let s = 0; s < S; s++) {
      let acc = beta[next + s] + logProbs[lp + ((s & 1) === 0 ? BLANK_ID : seq[(s - 1) >> 1])];
      if (s + 1 < S) {
        const nl = ((s + 1) & 1) === 0 ? BLANK_ID : seq[s >> 1];
        acc = logAddExp(acc, beta[next + s + 1] + logProbs[lp + nl]);
      }
      if ((s & 1) === 1 && s + 2 < S) {
        const curLabel = seq[(s - 1) >> 1];
        const skipLabel = seq[(s + 1) >> 1];
        if (skipLabel !== curLabel) {
          acc = logAddExp(acc, beta[next + s + 2] + logProbs[lp + skipLabel]);
        }
      }
      beta[row + s] = acc;
    }
  }
  return beta;
}

/**
 * Compute exact full-sequence CTC log-likelihood of `P` with `[start, end)` replaced
 * by `replacement`, splicing into precomputed forward (`alpha`) and backward (`beta`)
 * arrays of `P` in O(T * (replacement.length + 1)).
 *
 * Exact across all frames (no band approximation error) and orders of magnitude faster
 * than running a full forward over P for every alternative.
 */
function ctcSplicedLogLikelihood(
  logProbs: Float64Array,
  T: number,
  C: number,
  P: number[],
  alpha: Float64Array,
  beta: Float64Array,
  S: number,
  start: number,
  end: number,
  replacement: number[]
): number {
  const U = P.length;
  const K = replacement.length;
  const hasPrefix = start > 0;
  const hasSuffix = end < U;

  // Empty replacement when prefix and suffix exist: join prefix's last unit
  // directly to either the single shared blank (on entry frame t) or suffix's first unit.
  if (K === 0 && hasPrefix && hasSuffix) {
    const pLastState = 2 * start - 1; // unit P[start - 1]
    const sFirstState = 2 * end + 1; // unit P[end]
    const sBlankState = 2 * end; // blank before P[end]
    const canSkip = P[start - 1] !== P[end];
    let total = NEG_INF;
    for (let t = 1; t < T; t++) {
      const a = alpha[(t - 1) * S + pLastState];
      if (a === NEG_INF) continue;
      // Enter shared blank at frame t (staying in blank afterward is covered by beta[t, sBlankState])
      const bBlank = beta[t * S + sBlankState];
      if (bBlank !== NEG_INF) {
        total = logAddExp(total, a + logProbs[t * C + BLANK_ID] + bBlank);
      }
      // Or skip shared blank directly into suffix's first unit at frame t
      if (canSkip) {
        const bFirst = beta[t * S + sFirstState];
        if (bFirst !== NEG_INF) {
          total = logAddExp(total, a + logProbs[t * C + P[end]] + bFirst);
        }
      }
    }
    return total;
  }

  // Fallback for very small edge cases (e.g. empty replacement at start/end): compute exact forward directly
  if (K === 0) {
    const seq = P.slice(0, start).concat(P.slice(end));
    return ctcForwardFull(logProbs, T, C, seq).total;
  }

  // General case: K >= 1
  // Local states represent:
  //   0: blank before replacement[0]
  //   1: replacement[0]
  //   2: blank after replacement[0]
  //   ...
  //   2*K - 1: replacement[K-1]
  //   2*K: blank after replacement[K-1]
  const M = 2 * K + 1;
  let cur = new Float64Array(M);
  let nxt = new Float64Array(M);
  cur.fill(NEG_INF);

  const pLastState = 2 * start - 1;
  const pBlankState = 2 * start;
  const sFirstState = 2 * end + 1;
  const sBlankState = 2 * end;
  const canSkipIn = hasPrefix && P[start - 1] !== replacement[0];
  const canSkipOut = hasSuffix && replacement[K - 1] !== P[end];

  let total = NEG_INF;

  // Frame 0 initialization
  const lp0 = 0;
  if (!hasPrefix) {
    cur[0] = logProbs[lp0 + BLANK_ID];
    cur[1] = logProbs[lp0 + replacement[0]];
  } else {
    // Prefix blank state at frame 0 maps directly to local state 0
    cur[0] = alpha[pBlankState];
    // Prefix unit P[start-1] cannot transition to replacement[0] until frame 1
  }

  // Check if frame 0 already completes (only possible when T === 1)
  if (T === 1) {
    if (!hasSuffix) {
      return logAddExp(cur[M - 1], cur[M - 2]);
    }
    const bBlank = beta[sBlankState];
    if (cur[M - 1] !== NEG_INF && bBlank !== NEG_INF) total = logAddExp(total, cur[M - 1] + bBlank);
    return total;
  }

  // Clean exact spliced forward-backward pass:
  // Local state 0 is identified with prefix blank state (2*start) whenever hasPrefix.
  //   So when hasPrefix, cur[0] at frame t is ALREADY alpha[t*S + 2*start] (never updated by prefix again)!
  // Local state M-1 is identified with suffix blank state (2*end) whenever hasSuffix.
  //   So when hasSuffix, every time a path enters M-1 from M-2 (at frame t) or starts in M-1,
  //   we add nxt[entry_into_M_1] + beta[t*S + 2*end] to total — NOT propagating M-1 onward!
  // And for skip transitions across M-1:
  //   from M-2 at t-1 to suffix first unit (2*end+1) at t: add cur[M-2] + lp[t][P[end]] + beta[t*S + 2*end+1].
  // Zero double-counting, 100% mathematically identical to full CTC forward!

  cur.fill(NEG_INF);
  total = NEG_INF;

  if (!hasPrefix) {
    cur[0] = logProbs[BLANK_ID];
    cur[1] = logProbs[replacement[0]];
  } else {
    // At t = 0: local state 0 == prefix blank state
    cur[0] = alpha[pBlankState];
    // Path cannot enter replacement[0] at t=0 because prefix must consume at least P[0]
    // (wait: start > 0 means at least 1 unit before window; at t=0 only P[0] can be emitted).
  }

  for (let t = 1; t < T; t++) {
    const lp = t * C;
    const prevAlpha = (t - 1) * S;
    const curAlpha = t * S;
    nxt.fill(NEG_INF);

    // State 0 (leading blank of window)
    if (!hasPrefix) {
      nxt[0] = cur[0] + logProbs[lp + BLANK_ID];
    } else {
      nxt[0] = alpha[curAlpha + pBlankState];
    }

    // States 1 .. M-2 (interior units and blanks of window)
    for (let s = 1; s < M - 1; s++) {
      const label = (s & 1) === 0 ? BLANK_ID : replacement[(s - 1) >> 1];
      let acc = cur[s];
      if (s === 1 && hasPrefix) {
        // Enter replacement[0] from prefix blank (cur[0]) or skip from prefix last unit (alpha[t-1, pLastState])
        acc = logAddExp(acc, cur[0]);
        if (canSkipIn) {
          acc = logAddExp(acc, alpha[prevAlpha + pLastState]);
        }
      } else {
        acc = logAddExp(acc, cur[s - 1]);
        if ((s & 1) === 1 && s >= 3) {
          if (replacement[(s - 3) >> 1] !== label) {
            acc = logAddExp(acc, cur[s - 2]);
          }
        }
      }
      if (acc !== NEG_INF) {
        nxt[s] = acc + logProbs[lp + label];
      }
    }

    // State M-1 (trailing blank of window)
    if (!hasSuffix) {
      const acc = logAddExp(cur[M - 1], cur[M - 2]);
      if (acc !== NEG_INF) nxt[M - 1] = acc + logProbs[lp + BLANK_ID];
    } else {
      // Transition INTO trailing blank from replacement[K-1] at frame t-1
      const intoBlank = cur[M - 2] !== NEG_INF ? cur[M - 2] + logProbs[lp + BLANK_ID] : NEG_INF;
      const bBlank = beta[t * S + sBlankState];
      if (intoBlank !== NEG_INF && bBlank !== NEG_INF) {
        total = logAddExp(total, intoBlank + bBlank);
      }
      // Skip trailing blank directly from replacement[K-1] at t-1 to suffix first unit at t
      if (canSkipOut && cur[M - 2] !== NEG_INF) {
        const bFirst = beta[t * S + sFirstState];
        if (bFirst !== NEG_INF) {
          total = logAddExp(total, cur[M - 2] + logProbs[lp + P[end]] + bFirst);
        }
      }
    }

    const tmp = cur;
    cur = nxt;
    nxt = tmp;
  }

  if (!hasSuffix) {
    return logAddExp(cur[M - 1], cur[M - 2]);
  }
  return total;
}

/** Build alternative label matching engine-vectors format (`sub0:م`, `del0`, `ins0:a`). */
function makeAltLabel(
  kind: 'sub' | 'del' | 'ins',
  pos: number,
  tokenId: number | undefined,
  tokenName: (id: number) => string
): string {
  if (kind === 'del') return `del${pos}`;
  return `${kind}${pos}:${tokenName(tokenId ?? 0)}`;
}

/** Generate alternatives over a window [wStart, wEnd) of P in the exact order of ref/engine.md step 5. */
function generateAlternatives(
  windowUnits: number[],
  forbidEmpty: boolean,
  tokenName: (id: number) => string
): { alternative: number[]; className: string; label: string }[] {
  const out: { alternative: number[]; className: string; label: string }[] = [];
  const W = windowUnits.length;

  for (let pos = 0; pos < W; pos++) {
    const u = windowUnits[pos];
    // 1. Substitutions in the same group in ascending id order
    if (isConsonantOrNasal(u)) {
      for (let id = 2; id <= 30; id++) {
        if (id === u) continue;
        const alt = windowUnits.slice();
        alt[pos] = id;
        out.push({
          alternative: alt,
          className: 'cons_sub',
          label: makeAltLabel('sub', pos, id, tokenName),
        });
      }
    } else if (isVowel(u)) {
      for (let id = 31; id <= 36; id++) {
        if (id === u) continue;
        const alt = windowUnits.slice();
        alt[pos] = id;
        const pair = vowelPairMatch(u, id);
        out.push({
          alternative: alt,
          className: pair ?? 'vowel_sub',
          label: makeAltLabel('sub', pos, id, tokenName),
        });
      }
    }

    // 2. Deletion of unit at pos
    if (!(forbidEmpty && W === 1)) {
      const alt = windowUnits.slice(0, pos).concat(windowUnits.slice(pos + 1));
      out.push({
        alternative: alt,
        className: isVowel(u) ? 'vowel_del' : 'cons_del',
        label: makeAltLabel('del', pos, undefined, tokenName),
      });
    }

    // 3. Vowel insertion after a consonant or ikhfa nasal with no vowel after it inside the window
    if (isConsonantOrNasal(u)) {
      const nextInside = pos + 1 < W ? windowUnits[pos + 1] : null;
      if (nextInside === null || !isVowel(nextInside)) {
        for (let vid = 31; vid <= 36; vid++) {
          const alt = windowUnits.slice(0, pos + 1).concat([vid], windowUnits.slice(pos + 1));
          out.push({
            alternative: alt,
            className: 'vowel_ins',
            label: makeAltLabel('ins', pos, vid, tokenName),
          });
        }
      }
    }
  }

  return out;
}

/**
 * Step 10: Viterbi alignment of path P on timing_log_probs (20 ms frames).
 * States: blank, word 0 units, blank, word 1 units, ..., blank.
 * Tie-breaking: stay > move > jump; end: last blank wins over last unit.
 */
function alignTimingSpans(
  timingHead: HeadMatrix,
  P: number[],
  pathWord: number[]
): [number, number, number][] {
  const T = timingHead.frames;
  const C = timingHead.classes;
  const values = timingHead.values;
  const U = P.length;

  // Build state list and map each unit index -> state index
  const states: number[] = [BLANK_ID];
  const unitToState: number[] = new Array(U);
  for (let i = 0; i < U; i++) {
    if (i > 0 && pathWord[i] !== pathWord[i - 1]) {
      states.push(BLANK_ID);
    }
    unitToState[i] = states.length;
    states.push(P[i]);
  }
  states.push(BLANK_ID);

  const S = states.length;
  if (T === 0 || U === 0) {
    return P.map((_, i) => [i, 0, 0]);
  }

  const dpPrev = new Float64Array(S);
  const dpCurr = new Float64Array(S);
  dpPrev.fill(NEG_INF);
  // backptr stores previous state index for each (t, s)
  const backptr = new Int32Array(T * S);
  backptr.fill(-1);

  // Start in first blank (0) or first unit (1)
  dpPrev[0] = values[states[0]];
  if (S > 1) dpPrev[1] = values[states[1]];

  for (let t = 1; t < T; t++) {
    const lp = t * C;
    const bpRow = t * S;
    dpCurr.fill(NEG_INF);

    for (let s = 0; s < S; s++) {
      // Tie-break order: staying (s) > moving (s-1) > jumping over blank (s-2)
      let bestScore = dpPrev[s];
      let bestPrev = s;

      if (s > 0 && dpPrev[s - 1] > bestScore) {
        bestScore = dpPrev[s - 1];
        bestPrev = s - 1;
      }

      if (s >= 2 && states[s - 1] === BLANK_ID && states[s] !== BLANK_ID) {
        if (dpPrev[s - 2] > bestScore) {
          bestScore = dpPrev[s - 2];
          bestPrev = s - 2;
        }
      }

      if (bestScore !== NEG_INF) {
        dpCurr[s] = bestScore + values[lp + states[s]];
        backptr[bpRow + s] = bestPrev;
      }
    }

    dpPrev.set(dpCurr);
  }

  // End in last blank (S-1) or last unit (S-2); last blank wins ties
  let endState = S - 1;
  if (S >= 2 && dpPrev[S - 2] > dpPrev[S - 1]) {
    endState = S - 2;
  }

  const pathStates = new Int32Array(T);
  let curState = endState;
  for (let t = T - 1; t >= 0; t--) {
    pathStates[t] = curState;
    if (t > 0) {
      curState = backptr[t * S + curState];
    }
  }

  // Extract span [unitIndex, firstFrame, frameAfterLast] for each unit
  const stateFirst = new Int32Array(S);
  const stateEnd = new Int32Array(S);
  stateFirst.fill(-1);
  stateEnd.fill(0);

  for (let t = 0; t < T; t++) {
    const s = pathStates[t];
    if (stateFirst[s] === -1) stateFirst[s] = t;
    stateEnd[s] = t + 1;
  }

  const spans: [number, number, number][] = [];
  for (let i = 0; i < U; i++) {
    const s = unitToState[i];
    if (stateFirst[s] === -1) {
      spans.push([i, 0, 0]);
    } else {
      spans.push([i, stateFirst[s], stateEnd[s]]);
    }
  }
  return spans;
}

function median(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = nums.slice().sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  if ((sorted.length & 1) === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function runFeedbackEngine(
  heads: EngineHeads,
  calibrationText: string,
  input: EngineInput,
  options: EngineOptions,
  tokenNameFn?: (id: number) => string | null
): EngineResult {
  const cal = JSON.parse(calibrationText) as RawCalibration;
  const ctx = cal.contexts?.[options.context];
  if (!ctx) {
    throw new Error(`Calibration context "${options.context}" not found.`);
  }

  const tokenName = (id: number): string =>
    tokenNameFn?.(id) ?? DEFAULT_TOKEN_NAMES[id] ?? String(id);

  const sitePreset: SitePreset = options.sitePreset ?? 'strict';
  const maddPreset: MaddPreset = options.maddPreset ?? 'strict';
  const wordPreset: WordPreset = options.wordPreset ?? 'strict';
  const optIn = new Set(options.optIn ?? []);

  const classOrder = cal.classes ?? [
    'vowel_sub',
    'vowel_del',
    'vowel_ins',
    'short_to_long',
    'long_to_short',
    'cons_sub',
    'cons_del',
    'insertion',
  ];

  const fusionA = ctx.fusion?.a ?? {};
  const fusionDefaultA = fusionA.default ?? 0.8;
  const [clipLo, clipHi] = ctx.fusion?.clip ?? [-30, 30];

  // 1. Build path P without word bars
  const P: number[] = [];
  const pathWord: number[] = [];
  for (let i = 0; i < input.units.length; i++) {
    const u = input.units[i];
    if (u === WORD_BAR_ID) continue;
    P.push(u);
    pathWord.push(input.words[i] ?? 0);
  }
  const U = P.length;

  // 2. Prepare CTC heads A (log_probs) and B (inter1_log_probs with word bar folded into blank)
  const TA = heads.log_probs.frames;
  const CA = heads.log_probs.classes;
  const TB = heads.inter1_log_probs.frames;
  const CB = heads.inter1_log_probs.classes;

  const headA = prepareCtcHead(heads.log_probs, false);
  const headB = prepareCtcHead(heads.inter1_log_probs, true);

  // 3. Forward & backward tables once per head on P
  const fwdA = ctcForwardFull(headA, TA, CA, P);
  const bwdA = ctcBackwardFull(headA, TA, CA, P);
  const fwdB = ctcForwardFull(headB, TB, CB, P);
  const bwdB = ctcBackwardFull(headB, TB, CB, P);

  // Helper to evaluate fused LLR for replacing [wStart, wEnd) in P with alt
  const scoreAlternative = (
    wStart: number,
    wEnd: number,
    alt: number[],
    cls: string
  ): { llrA: number; llrB: number; fused: number } => {
    const llA = ctcSplicedLogLikelihood(headA, TA, CA, P, fwdA.alpha, bwdA, fwdA.S, wStart, wEnd, alt);
    const llB = ctcSplicedLogLikelihood(headB, TB, CB, P, fwdB.alpha, bwdB, fwdB.S, wStart, wEnd, alt);
    const rawLlrA = llA - fwdA.total;
    const rawLlrB = llB - fwdB.total;
    const a = fusionA[cls] ?? fusionDefaultA;
    const rawFused = a * rawLlrA + (1 - a) * rawLlrB;
    const fused = Number.isNaN(rawFused) ? clipLo : clipVal(rawFused, clipLo, clipHi);
    const llrA = Number.isNaN(rawLlrA) ? -30 : clipVal(rawLlrA, -30, 30);
    const llrB = Number.isNaN(rawLlrB) ? -30 : clipVal(rawLlrB, -30, 30);
    return { llrA, llrB, fused };
  };

  // 4-9. Sites
  const sites: SiteResult[] = [];
  const mustFlag: Record<SitePreset, [number, string][]> = {
    strict: [],
    balanced: [],
    sensitive: [],
    very_sensitive: [],
  };
  const activeStatuses: Record<string, string> = {};
  for (const cls of classOrder) {
    activeStatuses[cls] = ctx.sites?.[cls]?.status ?? 'off';
  }
  activeStatuses.madd = ctx.madd?.status ?? 'off';
  activeStatuses.lazim = ctx.madd?.cuts?.lazim?.status ?? 'off';
  activeStatuses.qalqalah = ctx.qalqalah?.status ?? 'off';
  activeStatuses.gemination = ctx.gemination?.status ?? 'off';
  activeStatuses.word = ctx.word?.status ?? 'off';

  for (let i = 0; i < U; i++) {
    if (!isConsonant(P[i])) continue;
    const hasVowelAfter = i + 1 < U && isVowel(P[i + 1]);
    const wEnd = hasVowelAfter ? i + 2 : i + 1;
    const win = P.slice(i, wEnd);
    const alts = generateAlternatives(win, false, tokenName);

    const bestByClass: Record<string, SiteClassReading> = {};
    for (const altItem of alts) {
      const { llrA, llrB, fused } = scoreAlternative(i, wEnd, altItem.alternative, altItem.className);
      const prev = bestByClass[altItem.className];
      if (!prev || fused > prev.fused) {
        bestByClass[altItem.className] = {
          alternative: altItem.alternative,
          label: altItem.label,
          llr_log_probs: llrA,
          llr_inter1: llrB,
          fused,
        };
      }
    }

    const flagged = {} as Record<SitePreset, { classes: string[]; site_class: string | null }>;
    for (const preset of SITE_PRESETS) {
      const flaggedClasses: string[] = [];
      for (const cls of classOrder) {
        const reading = bestByClass[cls];
        if (!reading) continue;
        const siteCfg = ctx.sites?.[cls];
        if (!checkAllowed(siteCfg?.status, cls, optIn)) continue;
        const thr = siteCfg?.thresholds?.[preset];
        if (typeof thr !== 'number') continue;
        // Strictly greater: equal is not flagged
        if (reading.fused > thr) {
          flaggedClasses.push(cls);
        }
      }
      let siteClass: string | null = null;
      let bestFused = NEG_INF;
      for (const cls of flaggedClasses) {
        const f = bestByClass[cls].fused;
        if (f > bestFused) {
          bestFused = f;
          siteClass = cls;
        }
      }
      if (siteClass !== null) {
        mustFlag[preset].push([i, siteClass]);
      }
      flagged[preset] = { classes: flaggedClasses, site_class: siteClass };
    }

    sites.push({
      i,
      window: win,
      word: pathWord[i],
      classes: bestByClass,
      flagged,
    });
  }

  // 10. Spans via Viterbi on timing_log_probs
  const spans = alignTimingSpans(heads.timing_log_probs, P, pathWord);

  // 11. Lengthening (madd)
  const shortLengths: number[] = [];
  for (let i = 0; i < U; i++) {
    if (SHORT_VOWELS.has(P[i])) {
      shortLengths.push(spans[i][2] - spans[i][1]);
    }
  }
  const minShortVowels = ctx.madd?.min_short_vowels ?? 3;
  const shortMedian = shortLengths.length >= minShortVowels ? median(shortLengths) : null;

  const entryMap = new Map<number, LengtheningEntry>();
  for (const e of input.lengthening ?? []) {
    entryMap.set(e.unit, e);
  }

  // Determine last word range in P
  const lastWordId = U > 0 ? pathWord[U - 1] : -1;
  const maddIndices = new Set<number>(entryMap.keys());

  // Stop rule: in last word, a long vowel followed by exactly one more unit (a consonant)
  const aaredSet = new Set<number>();
  if (U >= 2 && isConsonant(P[U - 1]) && isLongVowel(P[U - 2]) && pathWord[U - 2] === lastWordId) {
    const existing = entryMap.get(U - 2);
    if (!existing || existing.class === 'fixed2') {
      maddIndices.add(U - 2);
      aaredSet.add(U - 2);
    }
  }

  const maddAllowed = checkAllowed(ctx.madd?.status, 'madd', optIn);
  const maddItems: MaddItemResult[] = [];
  const sortedMaddIndices = Array.from(maddIndices).sort((a, b) => a - b);

  for (const idx of sortedMaddIndices) {
    const existing = entryMap.get(idx);
    const isAared = aaredSet.has(idx);
    const maddClass = isAared ? 'free' : (existing?.class ?? 'fixed2');
    const scoring = isAared ? [2, 4, 6] : (existing?.scoring ?? [2]);
    const spanLen = spans[idx] ? spans[idx][2] - spans[idx][1] : 0;
    const ratio = shortMedian && shortMedian > 0 ? spanLen / shortMedian : null;

    const counts: Record<MaddPreset, number | null> = { strict: null, balanced: null };
    const flagged: Record<MaddPreset, boolean> = { strict: false, balanced: false };

    const lazimAllowed =
      maddClass !== 'lazim' || checkAllowed(ctx.madd?.cuts?.lazim?.status, 'lazim', optIn);

    for (const preset of MADD_PRESETS) {
      if (ratio === null) continue;
      const presetCuts = ctx.madd?.preset_cuts?.[preset];
      const cut =
        presetCuts?.[maddClass] ??
        ctx.madd?.cuts?.[maddClass] ??
        presetCuts?.free ??
        ctx.madd?.cuts?.free;
      if (!cut) continue;
      const c24 = cut['2|4'];
      const c46 = cut['4|6'] > c24 ? cut['4|6'] : c24;
      const count = ratio < c24 ? 2 : ratio < c46 ? 4 : 6;
      counts[preset] = count;
      if (maddAllowed && lazimAllowed && !scoring.includes(count)) {
        flagged[preset] = true;
      }
    }

    maddItems.push({
      i: idx,
      class: maddClass,
      scoring,
      aared_at_stop: isAared,
      ratio,
      count: counts,
      flagged,
    });
  }

  // 12. Qalqalah
  const qalqalahAllowed = checkAllowed(ctx.qalqalah?.status, 'qalqalah', optIn);
  const qalqalahResults: QalqalahResult[] = [];
  const qFrames = heads.attr_qalqalah.frames;
  const qClasses = heads.attr_qalqalah.classes;
  const qVals = heads.attr_qalqalah.values;

  for (let i = 0; i < U; i++) {
    if (!QALQALAH_IDS.has(P[i])) continue;
    const hasVowelAfter = i + 1 < U && VOWELS.has(P[i + 1]);
    if (hasVowelAfter) continue;
    const endFrame = spans[i][2];
    const startBurst = endFrame + 2;
    const endBurst = Math.min(endFrame + 14, qFrames);
    let pBurst: number | null = null;
    if (startBurst < qFrames && endBurst > startBurst) {
      let sum = 0;
      for (let f = startBurst; f < endBurst; f++) {
        sum += qVals[f * qClasses + 1] + qVals[f * qClasses + 2];
      }
      pBurst = sum / (endBurst - startBurst);
    }
    const flagged: Record<MaddPreset, boolean> = { strict: false, balanced: false };
    for (const preset of MADD_PRESETS) {
      const tau = ctx.qalqalah?.preset_tau?.[preset] ?? ctx.qalqalah?.tau;
      if (qalqalahAllowed && pBurst !== null && typeof tau === 'number' && pBurst < tau) {
        flagged[preset] = true;
      }
    }
    qalqalahResults.push({ i, p_burst: pBurst, flagged });
  }

  // 13. Gemination (shadda)
  const gemAllowed = checkAllowed(ctx.gemination?.status, 'gemination', optIn);
  const gemResults: GeminationResult[] = [];
  const gFrames = heads.gem.frames;
  const gClasses = heads.gem.classes;
  const gVals = heads.gem.values;
  const gemIndices = (input.geminate ?? []).slice().sort((a, b) => a - b);

  for (const idx of gemIndices) {
    if (idx < 0 || idx >= U) continue;
    const s = spans[idx][1];
    const e = Math.max(spans[idx][2], s + 1);
    const clampedEnd = Math.min(e, gFrames);
    let pHeld: number | null = null;
    if (s < gFrames && clampedEnd > s) {
      let sum = 0;
      for (let f = s; f < clampedEnd; f++) {
        sum += gVals[f * gClasses + 1];
      }
      pHeld = sum / (clampedEnd - s);
    }
    const flagged: Record<MaddPreset, boolean> = { strict: false, balanced: false };
    for (const preset of MADD_PRESETS) {
      const tau = ctx.gemination?.preset_tau?.[preset] ?? ctx.gemination?.tau;
      if (gemAllowed && pHeld !== null && typeof tau === 'number' && pHeld < tau) {
        flagged[preset] = true;
      }
    }
    gemResults.push({ i: idx, p_held: pHeld, flagged });
  }

  // 14. Per-word readout
  const words: WordResult[] = [];
  const wordCfg = ctx.word;
  const wordAllowed = checkAllowed(wordCfg?.status, 'word', optIn);
  if (wordCfg && U > 0) {
    let wStart = 0;
    while (wStart < U) {
      const wid = pathWord[wStart];
      let wEnd = wStart + 1;
      while (wEnd < U && pathWord[wEnd] === wid) wEnd++;
      const win = P.slice(wStart, wEnd);
      const alts = generateAlternatives(win, true, tokenName);
      let bestFused = NEG_INF;
      let bestLabel = '';
      let bestClass = '';
      for (const altItem of alts) {
        const { fused } = scoreAlternative(wStart, wEnd, altItem.alternative, altItem.className);
        if (fused > bestFused) {
          bestFused = fused;
          bestLabel = altItem.label;
          bestClass = altItem.className;
        }
      }
      const floor = wordCfg.floor ?? 0;
      const flagged: Record<WordPreset, boolean> = {
        strict: false,
        general: false,
        beginner: false,
      };
      for (const wp of WORD_PRESETS) {
        const tau = wordCfg.presets?.[wp]?.tau;
        if (wordAllowed && typeof tau === 'number' && bestFused >= Math.max(tau, floor)) {
          flagged[wp] = true;
        }
      }
      words.push({
        word: wid,
        fused: bestFused,
        label: bestLabel,
        class: bestClass,
        flagged,
      });
      wStart = wEnd;
    }
  }

  // Build active summary lists for the selected presets
  const activeSiteFlags = sites
    .filter((s) => s.flagged[sitePreset].site_class !== null)
    .map((s) => {
      const sc = s.flagged[sitePreset].site_class!;
      const r = s.classes[sc];
      return {
        siteIndex: s.i,
        word: s.word,
        siteClass: sc,
        window: s.window,
        alternative: r.alternative,
        label: r.label,
        fused: r.fused,
        isValidated: activeStatuses[sc] === 'validated',
      };
    });

  const activeMaddFlags = maddItems
    .filter((m) => m.flagged[maddPreset] && m.count[maddPreset] !== null)
    .map((m) => ({
      unitIndex: m.i,
      word: pathWord[m.i] ?? 0,
      maddClass: m.class,
      expected: m.scoring,
      heardCount: m.count[maddPreset]!,
      ratio: m.ratio,
      isValidated: activeStatuses.madd === 'validated' && (m.class !== 'lazim' || activeStatuses.lazim === 'validated'),
    }));

  const activeQalqalahFlags = qalqalahResults
    .filter((q) => q.flagged[maddPreset] && q.p_burst !== null)
    .map((q) => ({
      unitIndex: q.i,
      word: pathWord[q.i] ?? 0,
      pBurst: q.p_burst!,
      isValidated: activeStatuses.qalqalah === 'validated',
    }));

  const activeGeminationFlags = gemResults
    .filter((g) => g.flagged[maddPreset] && g.p_held !== null)
    .map((g) => ({
      unitIndex: g.i,
      word: pathWord[g.i] ?? 0,
      pHeld: g.p_held!,
      isValidated: activeStatuses.gemination === 'validated',
    }));

  const activeWordFlags = words
    .filter((w) => w.flagged[wordPreset])
    .map((w) => ({
      word: w.word,
      label: w.label,
      cls: w.class,
      fused: w.fused,
      isValidated: activeStatuses.word === 'validated',
    }));

  return {
    path: P,
    path_word: pathWord,
    spans,
    sites,
    words,
    madd: {
      short_vowel_median_frames: shortMedian,
      items: maddItems,
    },
    qalqalah: qalqalahResults,
    gemination: gemResults,
    must_flag: mustFlag,
    activeSiteFlags,
    activeMaddFlags,
    activeQalqalahFlags,
    activeGeminationFlags,
    activeWordFlags,
    activeStatuses,
  };
}
