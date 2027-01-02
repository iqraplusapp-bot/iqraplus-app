// Unit test verifying src/lib/tajweedEngine.ts against every vector case
// with heads in tests/fixtures/engine-vectors-v4.0.json (exact tolerances).
import fs from 'node:fs';
import path from 'node:path';
import { runFeedbackEngine, type EngineHeads, type HeadMatrix } from '../src/lib/tajweedEngine';
import {
  applyCalibrationChanges,
  compareEngineResult,
  type EngineVectorsFile,
} from '../src/lib/engineVectors';

interface RawHead {
  frames: number;
  classes: number;
  float32le_base64: string;
}

function decodeHead(h: RawHead): HeadMatrix {
  const buf = Buffer.from(h.float32le_base64, 'base64');
  const floats = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  return { frames: h.frames, classes: h.classes, values: floats };
}

function main() {
  const fixturePath = path.resolve(process.cwd(), 'tests/fixtures/engine-vectors-v4.0.json');
  const data = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as EngineVectorsFile;
  const tol = data.tolerance;

  const headMap = new Map<string, EngineHeads>();
  for (const c of data.cases) {
    const own = (c as unknown as { heads?: Record<string, RawHead> }).heads;
    if (own) {
      headMap.set(c.id, {
        log_probs: decodeHead(own.log_probs),
        inter1_log_probs: decodeHead(own.inter1_log_probs),
        timing_log_probs: decodeHead(own.timing_log_probs),
        attr_qalqalah: decodeHead(own.attr_qalqalah),
        gem: decodeHead(own.gem),
      });
    }
  }

  let tested = 0;
  const failures: string[] = [];
  let maxLlrDiff = 0;
  let maxProbDiff = 0;
  let maxRatioDiff = 0;

  for (const c of data.cases) {
    const headsFrom = (c as unknown as { heads_from?: string | null }).heads_from;
    const heads = headMap.get(c.id) ?? (headsFrom ? headMap.get(headsFrom) : undefined);
    if (!heads) continue;

    tested++;
    const calText = applyCalibrationChanges(data.calibration, c.calibration_changes);

    const got = runFeedbackEngine(heads, calText, c.input, {
      context: c.context,
      optIn: c.opt_in ?? [],
    });

    const res = compareEngineResult(c, got, tol);
    failures.push(...res.failures);
    maxLlrDiff = Math.max(maxLlrDiff, res.maxLlrDiff);
    maxProbDiff = Math.max(maxProbDiff, res.maxProbDiff);
    maxRatioDiff = Math.max(maxRatioDiff, res.maxRatioDiff);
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
