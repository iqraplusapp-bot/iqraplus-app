// OpenRouter Free coaching tutor client for TajweedFormer post-take feedback.
// STRICT COMPLIANCE WITH QURAN LAB NPL-1.3 & ENGINE RULE:
// - This tutor NEVER listens to audio, NEVER diffs transcripts, NEVER creates,
//   alters, or overrides TajweedFormer flags, and NEVER judges live chunks.
// - It ONLY sends already-computed post-take flags from `src/lib/tajweedEngine.ts`
//   to our Express backend (`/api/ai/tutor`), which calls `openrouter/free`.
// - No API key is ever referenced or exposed in the browser bundle.

import type { EngineResult } from './tajweedEngine';
import type { AppLanguage } from './i18n';

export interface TutorRequest {
  surahName: string;
  surahNumber: number;
  ayahNumber: number;
  language: AppLanguage;
  engineResult: EngineResult;
}

function summarizeEngineFlags(res: EngineResult): string {
  const lines: string[] = [];
  for (const s of res.activeSiteFlags) {
    lines.push(`- Word ${s.word + 1}: site class "${s.siteClass}" (alternative ${s.label}, fused LLR ${s.fused.toFixed(2)})`);
  }
  for (const m of res.activeMaddFlags) {
    lines.push(
      `- Word ${m.word + 1}: madd (${m.maddClass}) expected ${m.expected.join('/')} counts, heard ${m.heardCount} counts`
    );
  }
  for (const q of res.activeQalqalahFlags) {
    lines.push(`- Word ${q.word + 1}: qalqalah site p_burst=${q.pBurst.toFixed(2)}`);
  }
  for (const g of res.activeGeminationFlags) {
    lines.push(`- Word ${g.word + 1}: gemination site p_held=${g.pHeld.toFixed(2)}`);
  }
  for (const w of res.activeWordFlags) {
    lines.push(`- Word ${w.word + 1}: word readout flag (${w.label}, fused LLR ${w.fused.toFixed(2)})`);
  }
  return lines.length > 0 ? lines.join('\n') : '(No spots were flagged under the strict preset.)';
}

export async function generateTutorExplanation(
  req: TutorRequest,
  onChunk?: (partialText: string) => void
): Promise<string> {
  const res = await fetch('/api/ai/tutor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      surahName: req.surahName,
      surahNumber: req.surahNumber,
      ayahNumber: req.ayahNumber,
      language: req.language,
      flagsSummary: summarizeEngineFlags(req.engineResult),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as { explanation?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Tutor AI sedang tidak tersedia.');
  }

  const text = typeof data.explanation === 'string' ? data.explanation.trim() : '';
  if (!text) {
    throw new Error('Tutor AI tidak mengembalikan penjelasan.');
  }

  onChunk?.(text);
  return text;
}
