// Live check of the feedback engine against Quran Lab's engine vectors
// (https://sdk.quranlab.ai/skills/quranlab-sdk/ref/engine.md, "Prove it: the vectors").
// Plays every sample clip of the loaded model on the CPU engine in each context of the
// vector file, takes the five heads from session.finish(), runs the app's engine with
// model.calibration and model.reference, and compares with that context's cases.
// Development tool: the vector file is fetched from the dev server.

import {
  ENGINE_HEAD_NAMES,
  extractEngineHeads,
  getTajweedModel,
  loadReferenceInput,
  type TajweedModel,
} from './tajweedFormer';
import { runFeedbackEngine, type EngineHeads, type EngineInput } from './tajweedEngine';
import {
  applyCalibrationChanges,
  applyMutationToInput,
  compareEngineResult,
  pathUnitAt,
  type EngineVectorsFile,
  type VectorCase,
} from './engineVectors';

export const ENGINE_VECTORS_FILE_PATH = '/tests/fixtures/engine-vectors-v4.0.json';

export interface LiveCheckProgress {
  stage: 'clip' | 'engine';
  done: number;
  total: number;
  label: string;
}

export interface LiveCheckReport {
  ok: boolean;
  /** Set when the check could not run (no vector file, no calibration, other model). */
  skipped?: string;
  file: string;
  modelVersion: string;
  modelBuild: string;
  calibrationSha256: string | null;
  contexts: string[];
  clipRuns: { context: string; clip: string; frames: number; error?: string }[];
  tested: number;
  passed: number;
  failed: number;
  skippedCases: number;
  failures: string[];
  maxLlrDiff: number;
  maxProbDiff: number;
  maxRatioDiff: number;
}

function runClipTake(
  model: TajweedModel,
  clipName: string,
  context: string
): Promise<{ heads: EngineHeads | null; frames: number }> {
  return (async () => {
    const clip = model.sampleClips.find((c) => c.name === clipName);
    if (!clip) throw new Error(`sample clip not found: ${clipName}`);
    const session = await model.listen({
      from: clip,
      heads: [...ENGINE_HEAD_NAMES],
      backend: 'cpu',
      pace: 'fast',
      context,
    });
    for await (const _chunk of session.chunks) {
      // drain the take; the heads are read once, after it ends
    }
    const takeHeads = await session.finish();
    const extracted = extractEngineHeads(takeHeads);
    const frames = takeHeads.get('log_probs')?.frames ?? 0;
    return { heads: extracted, frames };
  })();
}

export async function runEngineVectorsLiveCheck(options?: {
  onProgress?: (progress: LiveCheckProgress) => void;
}): Promise<LiveCheckReport> {
  const model = await getTajweedModel();
  const report: LiveCheckReport = {
    ok: false,
    file: ENGINE_VECTORS_FILE_PATH,
    modelVersion: model.version,
    modelBuild: model.build,
    calibrationSha256: model.calibration?.sha256 ?? null,
    contexts: [],
    clipRuns: [],
    tested: 0,
    passed: 0,
    failed: 0,
    skippedCases: 0,
    failures: [],
    maxLlrDiff: 0,
    maxProbDiff: 0,
    maxRatioDiff: 0,
  };

  let fixture: EngineVectorsFile;
  try {
    const res = await fetch(ENGINE_VECTORS_FILE_PATH, { cache: 'no-store' });
    if (!res.ok) {
      return { ...report, skipped: `No engine vectors file at ${ENGINE_VECTORS_FILE_PATH} (${res.status}).` };
    }
    fixture = (await res.json()) as EngineVectorsFile;
  } catch (err) {
    return {
      ...report,
      skipped: `No engine vectors file at ${ENGINE_VECTORS_FILE_PATH}: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const calibration = model.calibration;
  if (!calibration) {
    return { ...report, skipped: 'This model has no calibration; the engine cannot run.' };
  }
  const fileCalibrationSha = fixture.model?.calibration_sha256;
  if (fileCalibrationSha && fileCalibrationSha.toLowerCase() !== calibration.sha256.toLowerCase()) {
    return { ...report, skipped: 'No engine vectors for calibration yet.' };
  }
  if (!model.reference) {
    return { ...report, skipped: 'This model has no reference; the engine cannot run.' };
  }

  const contexts = fixture.model?.contexts?.length
    ? [...fixture.model.contexts]
    : [...new Set(fixture.cases.map((c) => c.context))];
  report.contexts = contexts;

  const sampleClipNames = new Set(model.sampleClips.map((c) => c.name));
  const isPlayable = (c: VectorCase) =>
    c.clip_set !== 'apple-bundled' && sampleClipNames.has(c.clip) && model.contexts.includes(c.context);

  // 1. One CPU-engine take per (context, sample clip) used by that context's cases.
  const takes = new Map<string, { heads: EngineHeads | null; frames: number }>();
  const clipWork: { context: string; clip: string }[] = [];
  for (const context of contexts) {
    if (!model.contexts.includes(context)) continue;
    const clips = [
      ...new Set(fixture.cases.filter((c) => c.context === context && isPlayable(c)).map((c) => c.clip)),
    ];
    for (const clip of clips) clipWork.push({ context, clip });
  }
  let clipIndex = 0;
  for (const { context, clip } of clipWork) {
    clipIndex++;
    options?.onProgress?.({
      stage: 'clip',
      done: clipIndex,
      total: clipWork.length,
      label: `clip ${clipIndex}/${clipWork.length} · ${context} · ${clip}`,
    });
    try {
      const take = await runClipTake(model, clip, context);
      takes.set(`${context}|${clip}`, take);
      report.clipRuns.push({ context, clip, frames: take.frames });
      if (!take.heads) {
        report.failures.push(`[${context}/${clip}] session.finish() did not return all five heads`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      takes.set(`${context}|${clip}`, { heads: null, frames: 0 });
      report.clipRuns.push({ context, clip, frames: 0, error: message });
      report.failures.push(`[${context}/${clip}] take failed: ${message}`);
    }
  }

  // 2. Reference-derived input per ayah (model.reference, as the app loads it).
  const refInputs = new Map<string, EngineInput | null>();
  const getRefInput = async (surah: number, ayah: number): Promise<EngineInput | null> => {
    const key = `${surah}:${ayah}`;
    if (!refInputs.has(key)) {
      try {
        refInputs.set(key, await loadReferenceInput(model, surah, ayah));
      } catch {
        refInputs.set(key, null);
      }
    }
    return refInputs.get(key) ?? null;
  };

  // 3. Every case of each context, compared like the unit test.
  const tol = fixture.tolerance;
  let caseIndex = 0;
  for (const c of fixture.cases) {
    caseIndex++;
    options?.onProgress?.({
      stage: 'engine',
      done: caseIndex,
      total: fixture.cases.length,
      label: `case ${caseIndex}/${fixture.cases.length} · ${c.id}`,
    });
    const take = takes.get(`${c.context}|${c.clip}`);
    if (!isPlayable(c) || !take?.heads) {
      report.skippedCases++;
      continue;
    }
    const refInput = await getRefInput(c.ayah[0], c.ayah[1]);
    if (!refInput) {
      report.skippedCases++;
      report.failures.push(`[${c.id}] model.reference gave no input for ${c.ayah[0]}:${c.ayah[1]}`);
      continue;
    }

    let input: EngineInput;
    if (c.kind === 'probe') {
      input = c.input;
    } else if (c.kind === 'mutated' && c.mutation) {
      const before = pathUnitAt(refInput.units, c.mutation.unit);
      if (before !== c.mutation.from) {
        report.failed++;
        report.tested++;
        report.failures.push(
          `[${c.id}] model.reference unit ${c.mutation.unit} is ${before}, the case mutates ${c.mutation.from}`
        );
        continue;
      }
      input = applyMutationToInput(refInput, c.mutation);
    } else {
      input = refInput;
    }

    const calText = applyCalibrationChanges(calibration.text, c.calibration_changes);
    const got = runFeedbackEngine(
      take.heads,
      calText,
      input,
      { context: c.context, optIn: c.opt_in ?? [] },
      (id) => model.tokens.name(id)
    );
    const res = compareEngineResult(c, got, tol);
    report.tested++;
    report.maxLlrDiff = Math.max(report.maxLlrDiff, res.maxLlrDiff);
    report.maxProbDiff = Math.max(report.maxProbDiff, res.maxProbDiff);
    report.maxRatioDiff = Math.max(report.maxRatioDiff, res.maxRatioDiff);
    if (res.failures.length === 0) {
      report.passed++;
    } else {
      report.failed++;
      report.failures.push(...res.failures);
    }
  }

  report.ok = report.failed === 0 && report.tested > 0 && report.failures.length === 0;
  return report;
}
