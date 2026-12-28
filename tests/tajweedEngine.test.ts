// Unit test verifying src/lib/tajweedEngine.ts against every vector case
// with heads in tests/fixtures/engine-vectors-v4.0.json (exact tolerances).
import fs from 'node:fs';
import path from 'node:path';
import {
  runFeedbackEngine,
  type EngineHeads,
  type EngineInput,
  type HeadMatrix,
  type MaddPreset,
  type SitePreset,
  type WordPreset,
} from '../src/lib/tajweedEngine';

interface RawHead {
  frames: number;
  classes: number;
  float32le_base64: string;
}

interface VectorCase {
  id: string;
  context: string;
  clip: string;
  kind: string;
  ayah: string;
  input: EngineInput;
  calibration_changes: Record<string, unknown>;
  opt_in: string[];
  must_flag: Record<SitePreset, [number, string][]>;
  path: number[];
  path_word: number[];
  sites: {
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
  }[];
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
  heads?: Record<string, RawHead>;
  heads_from?: string | null;
}

interface VectorsFile {
  tolerance: { llr: number; probability: number; ratio: number; spans: number };
  calibration: string;
  cases: VectorCase[];
}

function decodeHead(h: RawHead): HeadMatrix {
  const buf = Buffer.from(h.float32le_base64, 'base64');
  const floats = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  return { frames: h.frames, classes: h.classes, values: floats };
}

function applyChanges(obj: Record<string, unknown>, changes: Record<string, unknown>): string {
  const clone = JSON.parse(JSON.stringify(obj)) as Record<string, unknown>;
  for (const [dotPath, value] of Object.entries(changes)) {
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

function main() {
  const fixturePath = path.resolve(process.cwd(), 'tests/fixtures/engine-vectors-v4.0.json');
  const data = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as VectorsFile;
  const baseCal = JSON.parse(data.calibration) as Record<string, unknown>;
  const tol = data.tolerance;

  const headMap = new Map<string, EngineHeads>();
  for (const c of data.cases) {
    if (c.heads) {
      headMap.set(c.id, {
        log_probs: decodeHead(c.heads.log_probs),
        inter1_log_probs: decodeHead(c.heads.inter1_log_probs),
        timing_log_probs: decodeHead(c.heads.timing_log_probs),
        attr_qalqalah: decodeHead(c.heads.attr_qalqalah),
        gem: decodeHead(c.heads.gem),
      });
    }
  }

  let tested = 0;
  const failures: string[] = [];
  let maxLlrDiff = 0;
  let maxProbDiff = 0;
  let maxRatioDiff = 0;

  for (const c of data.cases) {
    const heads = c.heads ? headMap.get(c.id) : (c.heads_from ? headMap.get(c.heads_from) : undefined);
    if (!heads) continue;

    tested++;
    const calText = Object.keys(c.calibration_changes ?? {}).length > 0
      ? applyChanges(baseCal, c.calibration_changes)
      : data.calibration;

    const got = runFeedbackEngine(heads, calText, c.input, {
      context: c.context,
      optIn: c.opt_in ?? [],
    });

    // Check path & spans
    if (JSON.stringify(got.path) !== JSON.stringify(c.path)) {
      failures.push(`[${c.id}] path mismatch`);
    }
    if (JSON.stringify(got.spans) !== JSON.stringify(c.spans)) {
      const firstDiff = c.spans.findIndex((s, i) => JSON.stringify(s) !== JSON.stringify(got.spans[i]));
      failures.push(`[${c.id}] spans mismatch at ${firstDiff}: exp=${JSON.stringify(c.spans[firstDiff])} got=${JSON.stringify(got.spans[firstDiff])}`);
    }

    // Check sites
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
            failures.push(`[${c.id}] site ${es.i}.${cls} llr diff: A=${dA.toFixed(6)} B=${dB.toFixed(6)} F=${dF.toFixed(6)}`);
          }
          if (JSON.stringify(gr.alternative) !== JSON.stringify(er.alternative)) {
            failures.push(`[${c.id}] site ${es.i}.${cls} alt mismatch: exp=${JSON.stringify(er.alternative)} got=${JSON.stringify(gr.alternative)}`);
          }
        }
        if (JSON.stringify(gs.flagged) !== JSON.stringify(es.flagged)) {
          failures.push(`[${c.id}] site ${es.i} flagged mismatch: exp=${JSON.stringify(es.flagged)} got=${JSON.stringify(gs.flagged)}`);
        }
      }
    }

    // Check must_flag
    for (const preset of ['strict', 'balanced', 'sensitive', 'very_sensitive'] as SitePreset[]) {
      if (JSON.stringify(got.must_flag[preset]) !== JSON.stringify(c.must_flag[preset])) {
        failures.push(`[${c.id}] must_flag.${preset} mismatch: exp=${JSON.stringify(c.must_flag[preset])} got=${JSON.stringify(got.must_flag[preset])}`);
      }
    }

    // Check words
    if (got.words.length !== c.words.length) {
      failures.push(`[${c.id}] words count mismatch: exp=${c.words.length} got=${got.words.length}`);
    } else {
      for (let i = 0; i < c.words.length; i++) {
        const ew = c.words[i];
        const gw = got.words[i];
        const dF = Math.abs(gw.fused - ew.fused);
        maxLlrDiff = Math.max(maxLlrDiff, dF);
        if (dF > tol.llr) {
          failures.push(`[${c.id}] word ${ew.word} fused diff=${dF.toFixed(6)} (exp=${ew.fused} got=${gw.fused})`);
        }
        if (JSON.stringify(gw.flagged) !== JSON.stringify(ew.flagged)) {
          failures.push(`[${c.id}] word ${ew.word} flagged mismatch: exp=${JSON.stringify(ew.flagged)} got=${JSON.stringify(gw.flagged)}`);
        }
      }
    }

    // Check madd
    if (got.madd.short_vowel_median_frames !== c.madd.short_vowel_median_frames) {
      failures.push(`[${c.id}] madd median mismatch: exp=${c.madd.short_vowel_median_frames} got=${got.madd.short_vowel_median_frames}`);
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

    // Check qalqalah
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
          failures.push(`[${c.id}] qalqalah ${eq.i} flagged mismatch: exp=${JSON.stringify(eq.flagged)} got=${JSON.stringify(gq.flagged)}`);
        }
      }
    }

    // Check gemination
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
          failures.push(`[${c.id}] gemination ${eg.i} flagged mismatch: exp=${JSON.stringify(eg.flagged)} got=${JSON.stringify(gg.flagged)}`);
        }
      }
    }
  }

  console.log(
    `TajweedEngine vector test: tested=${tested}, failures=${failures.length}, maxLlrDiff=${maxLlrDiff.toExponential(3)}, maxProbDiff=${maxProbDiff.toExponential(3)}, maxRatioDiff=${maxRatioDiff.toExponential(3)}`
  );
  if (failures.length > 0) {
    console.error(failures.slice(0, 20).join('\n'));
    process.exit(1);
  }
}

main();
